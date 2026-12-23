import Darwin
import Foundation

/// The Engine's data folder in the app's own storage, for the phone build's file layer
/// (packages/server/src/platform-web/device-files.ts), to the same contract as Android's DeviceFiles.java.
/// DeviceFilesPlugin carries the calls from the core's page.
///
/// Everything sits in one folder, engine/ in the app's Application Support: the data is engine/data, and engine/writing
/// holds a write's bytes until they replace the file, and what a remove takes out. Both are on one file system, so a
/// rename from one to the other is one step. A start empties engine/writing, which only a stop in mid-call leaves
/// anything in.
///
/// Each call is done and on disk when it returns, so a stop or a power cut leaves the old file or the new one, never a
/// part. A part write and setSize are the exception: they change the file in place and are on disk once sync has run.
/// On Apple's systems fsync promises none of that: after it a power cut can lose the bytes, or keep a later change
/// without them, and for a folder it does nothing at all. So:
/// - a file's bytes get F_BARRIERFSYNC before the rename that shows them: nothing after it reaches the storage first;
/// - the folder gets F_FULLFSYNC after the rename, which waits until all of it is in permanent storage.
///
/// A path is relative to the data folder, with "/" between names, and is refused (EACCES, nothing touched) when a name
/// is empty, "." or "..", when it holds a NUL or is not UTF-8 (half of a UTF-16 pair is not), or when any part of it
/// that exists is a link. Links are never followed and never listed. Not thread-safe: the plugin calls it from one queue.
final class DeviceFiles {
    /// A call that failed, with Node's name for the reason, which the page's backend passes on to the file layer.
    struct Failure: Error {
        let code: String
        let message: String
    }

    /// The largest position, length or size a call takes: what a JavaScript number holds exactly, 2^53 - 1.
    static let most: Int64 = (1 << 53) - 1

    #if DEBUG
    /// For the check: a folder's sync fails, as on a failing disk.
    var folderSyncFails = false
    /// For the check: a write waits half a second with half of its bytes in the file, so that a stop comes in the middle.
    var pausesWrites = false
    #endif

    let root: String
    private let writing: String
    /// Names the next temporary file or folder in engine/writing.
    private var next = 0

    init(folder: URL) {
        root = folder.appendingPathComponent("data").path
        writing = folder.appendingPathComponent("writing").path
    }

    /// Empties engine/writing and makes both folders, on disk. Call before any other.
    func open() throws {
        let manager = FileManager.default
        if manager.fileExists(atPath: writing) { try manager.removeItem(atPath: writing) }
        for folder in [root, writing] {
            try manager.createDirectory(atPath: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        }
        let engine = Self.parent(root)
        try syncFolder(engine)
        try syncFolder(Self.parent(engine))
    }

    // MARK: The eleven calls

    /// Every file and folder under the data folder, the data folder itself left out, as UTF-8 text: four fields per
    /// entry, each ended by a NUL, which no file name can hold. "D" or "F", the size in bytes (0 for a folder), the
    /// time of the last change in milliseconds, and the path with "/". Links and anything that is not a file or a
    /// folder are left out, and a link to a folder is not entered.
    func list() throws -> Data {
        var out = Data()
        var start: [UnsafeMutablePointer<CChar>?] = [strdup(root), nil]
        defer { free(start[0]) }
        guard let walk = fts_open(&start, FTS_PHYSICAL | FTS_NOCHDIR, nil) else { throw Self.failure(errno, "The data folder") }
        defer { fts_close(walk) }
        let above = root.utf8.count + 1
        errno = 0
        while let entry = fts_read(walk) {
            let kind = Int32(entry.pointee.fts_info)
            switch kind {
            case FTS_D where entry.pointee.fts_level > 0, FTS_F:
                guard let info = entry.pointee.fts_statp?.pointee, let path = entry.pointee.fts_path else { continue }
                let time = Int(info.st_mtimespec.tv_sec) * 1000 + info.st_mtimespec.tv_nsec / 1_000_000
                out.append(contentsOf: "\(kind == FTS_D ? "D" : "F")\0\(kind == FTS_D ? 0 : info.st_size)\0\(time)\0".utf8)
                out.append(UnsafeRawPointer(path + above).assumingMemoryBound(to: UInt8.self), count: strlen(path + above) + 1)
            case FTS_DNR, FTS_ERR, FTS_NS:
                // A folder the walk could not read: a list without it would tell the layer its files are gone.
                throw Failure(code: "EIO", message: "Could not list the data folder: \(Self.reason(entry.pointee.fts_errno))")
            default:
                break
            }
            errno = 0
        }
        if errno != 0 { throw Failure(code: "EIO", message: "Could not list the data folder: \(Self.reason(errno))") }
        return out
    }

    /// A file's bytes.
    func read(_ path: String?) throws -> Data {
        try readPart(path, position: 0, length: Self.most)
    }

    /// Up to `length` bytes from `position`: fewer at the end of the file, none at or past it. Only they are held.
    func readPart(_ path: String?, position: Int64, length: Int64) throws -> Data {
        let file = try resolve(path)
        return try opened(file, O_RDONLY) { descriptor in
            let count = max(0, min(length, try Self.size(descriptor, file) - position))
            // The most one read(2) takes, and more than a page can hold.
            guard count <= Int64(Int32.max) else { throw Failure(code: "EIO", message: "\(file) is too large to read at once") }
            if count == 0 { return Data() }
            guard let bytes = malloc(Int(count)) else { throw Failure(code: "EIO", message: "\(file) does not fit in the app's memory") }
            var done = 0
            while done < count {
                let read = pread(descriptor, bytes + done, Int(count) - done, position + Int64(done))
                if read < 0, errno == EINTR { continue }
                if read < 0 {
                    let failure = Self.failure(errno, file)
                    free(bytes)
                    throw failure
                }
                if read == 0 { break }
                done += read
            }
            return Data(bytesNoCopy: bytes, count: done, deallocator: .free)
        }
    }

    /// Creates the file or replaces all of its bytes: they go to a new file in engine/writing, which takes the file's
    /// place in one step (place). A failure leaves the file as it was.
    func write(_ path: String?, _ data: Data) throws {
        let file = try resolve(path)
        let temporary = temporaryName("w")
        defer { unlink(temporary) }
        try opened(temporary, O_WRONLY | O_CREAT | O_EXCL) { descriptor in
            #if DEBUG
            if pausesWrites {
                try Self.write(data.prefix(data.count / 2), to: descriptor, at: 0, file)
                Thread.sleep(forTimeInterval: 0.5)
            }
            #endif
            try Self.write(data, to: descriptor, at: 0, file)
            try Self.barrier(descriptor, file)
        }
        try place(temporary, at: file)
    }

    /// Writes `data` at `position`, in place, in the file or in a new one whose folder exists. A position past the end
    /// leaves zeros before the part; an empty part makes a missing file and changes no size. Not all or nothing: a
    /// failure or a stop may leave some of the part written, the file made or longer, and changes no byte outside the
    /// part. On disk once sync has run. Each call opens and closes the file.
    func writePart(_ path: String?, position: Int64, _ data: Data) throws {
        guard position <= Self.most - Int64(data.count) else {
            throw Failure(code: "EINVAL", message: "A part write ending past 2^53 - 1")
        }
        let file = try resolve(path)
        try opened(file, O_WRONLY | O_CREAT) { descriptor in
            _ = try Self.size(descriptor, file)
            try Self.write(data, to: descriptor, at: position, file)
        }
    }

    /// Makes a file `size` bytes long: shorter drops its end, longer adds zeros. The file exists. On disk once sync has
    /// run.
    func setSize(_ path: String?, size: Int64) throws {
        let file = try resolve(path)
        try opened(file, O_WRONLY) { descriptor in
            _ = try Self.size(descriptor, file)
            try Self.call(file) { ftruncate(descriptor, size) }
        }
    }

    /// Puts what part writes and setSize did to a file on disk, with its name in its folder. The file exists.
    func sync(_ path: String?) throws {
        let file = try resolve(path)
        try opened(file, O_RDONLY) { descriptor in
            _ = try Self.size(descriptor, file)
            try Self.barrier(descriptor, file)
        }
        try syncFolder(Self.parent(file))
    }

    /// Removes a file, or a folder with everything in it. It is first renamed into engine/writing in one step, so it is
    /// gone whole even when a stop interrupts the removal of what it held, which the next start finishes.
    func remove(_ path: String?) throws {
        let file = try resolve(path)
        let away = temporaryName("r")
        try Self.call(file) { Darwin.rename(file, away) }
        do {
            try syncFolder(Self.parent(file))
        } catch {
            guard Darwin.rename(away, file) == 0 else {
                throw Failure(code: "EIO", message: "\(file) is removed, but its folder could not be synced: \(error)")
            }
            throw error
        }
        // It is out of the data folder already; the next start clears what this leaves.
        try? FileManager.default.removeItem(atPath: away)
    }

    /// Moves a file or folder, replacing a file or an empty folder at `to`. When only the last sync fails, the call
    /// fails with the move done.
    func rename(_ from: String?, to: String?) throws {
        let source = try resolve(from)
        let target = try resolve(to)
        try Self.call("\(source) -> \(target)") { Darwin.rename(source, target) }
        // One F_FULLFSYNC takes everything given to the storage before it along.
        if Self.parent(source) != Self.parent(target) {
            try opened(Self.parent(source), O_RDONLY) { try Self.barrier($0, source) }
        }
        try syncFolder(Self.parent(target))
    }

    /// Copies a file to `to`, making or replacing a file there, all or nothing as write is. The copy is a clone: it
    /// shares the source's blocks until either file changes, so it takes no time and no space whatever the size.
    /// copyfile(3) copies the bytes itself where the file system has no clones, which no iPhone's lacks.
    func copy(_ from: String?, to: String?) throws {
        let source = try resolve(from)
        let target = try resolve(to)
        let temporary = temporaryName("c")
        defer { unlink(temporary) }
        try opened(source, O_RDONLY) { descriptor in
            _ = try Self.size(descriptor, source)
            // What part writes left in memory, so the clone's blocks hold it.
            try Self.call(source) { fsync(descriptor) }
        }
        try Self.call("\(source) -> \(target)") { copyfile(source, temporary, nil, copyfile_flags_t(COPYFILE_CLONE)) }
        try opened(temporary, O_WRONLY) { descriptor in
            // A clone keeps its source's time; a copy is a new file, as on Android.
            try Self.call(target) { futimes(descriptor, nil) }
            try Self.barrier(descriptor, target)
        }
        try place(temporary, at: target)
    }

    /// Makes one folder. A folder already there is kept, and its parent is synced again, in case the call that made it
    /// failed to; a file there answers EEXIST.
    func makeFolder(_ path: String?) throws {
        let folder = try resolve(path)
        if mkdir(folder, 0o700) != 0 {
            let reason = errno
            guard reason == EEXIST, Self.isFolder(folder) else { throw Self.failure(reason, folder) }
        }
        try syncFolder(Self.parent(folder))
    }

    // MARK: Bytes and syncs

    /// Puts a whole, synced file of engine/writing at `target` in one step, then that change on disk. A file already
    /// there changes places with it, so until the folder is synced the old file stays whole in engine/writing: when the
    /// sync fails, the two change back and the failed call has changed nothing. (Android gives an app neither the
    /// exchange nor a hard link, so there the new file stays.) The caller deletes what is left at `temporary`.
    private func place(_ temporary: String, at target: String) throws {
        if Self.isFolder(target) { throw Failure(code: "EISDIR", message: "\(target) is a folder") }
        let replaces = access(target, F_OK) == 0
        try Self.call(target) { renamex_np(temporary, target, UInt32(replaces ? RENAME_SWAP : RENAME_EXCL)) }
        do {
            try syncFolder(Self.parent(target))
        } catch {
            if (replaces ? renamex_np(temporary, target, UInt32(RENAME_SWAP)) : Darwin.rename(target, temporary)) != 0 {
                throw Failure(code: "EIO", message: "\(target) holds the new bytes, but its folder could not be synced: \(error)")
            }
            throw error
        }
    }

    /// Runs `work` with a file or folder open, never through a link, and closes it.
    private func opened<Value>(_ path: String, _ flags: Int32, _ work: (Int32) throws -> Value) throws -> Value {
        let descriptor = try Self.call(path) { Darwin.open(path, flags | O_NOFOLLOW | O_CLOEXEC, 0o600) }
        defer { close(descriptor) }
        return try work(descriptor)
    }

    /// An open file's size; a folder is refused with EISDIR and anything that is not a file with EIO.
    private static func size(_ descriptor: Int32, _ path: String) throws -> Int64 {
        var info = stat()
        try call(path) { fstat(descriptor, &info) }
        switch info.st_mode & S_IFMT {
        case S_IFREG: return info.st_size
        case S_IFDIR: throw Failure(code: "EISDIR", message: "\(path) is a folder")
        default: throw Failure(code: "EIO", message: "\(path) is not a file")
        }
    }

    private static func write(_ data: Data, to descriptor: Int32, at position: Int64, _ path: String) throws {
        try data.withUnsafeBytes { bytes in
            var done = 0
            while done < bytes.count {
                // write(2) takes no more than INT_MAX bytes at once.
                done += try call(path) {
                    pwrite(descriptor, bytes.baseAddress! + done, min(bytes.count - done, Int(Int32.max)), position + Int64(done))
                }
            }
        }
    }

    /// Everything written to a file so far reaches the storage before anything written after.
    private static func barrier(_ descriptor: Int32, _ path: String) throws {
        try call(path) { fcntl(descriptor, F_BARRIERFSYNC) }
    }

    /// Puts a folder's changed names in permanent storage, with everything given to the storage before.
    private func syncFolder(_ folder: String) throws {
        #if DEBUG
        if folderSyncFails { throw Self.failure(EIO, folder) }
        #endif
        try opened(folder, O_RDONLY) { descriptor in _ = try Self.call(folder) { fcntl(descriptor, F_FULLFSYNC) } }
    }

    private func temporaryName(_ kind: String) -> String {
        next += 1
        return "\(writing)/\(kind)\(next)"
    }

    // MARK: Paths, links and errors

    /// The file a path from the page names, inside the data folder.
    private func resolve(_ path: String?) throws -> String {
        let refused = Failure(code: "EACCES", message: "Refused a path that leaves the data folder or passes a link")
        guard let path, !path.utf8.contains(0) else { throw refused }
        var file = root
        // What the next name is in: a folder, something else, or 0 once nothing is there, and then nothing further along
        // is a link.
        var holder = S_IFDIR
        var inFile = false
        // Bytes, not characters: Swift takes "/" and an accent after it for one character.
        for bytes in path.utf8.split(separator: UInt8(ascii: "/"), omittingEmptySubsequences: false) {
            let name = String(decoding: bytes, as: UTF8.self)
            if name.isEmpty || name == "." || name == ".." { throw refused }
            file += "/" + name
            guard holder == S_IFDIR else {
                if holder != 0 { inFile = true }
                holder = 0
                continue
            }
            var info = stat()
            if lstat(file, &info) == 0 {
                holder = info.st_mode & S_IFMT
                if holder == S_IFLNK { throw refused }
            } else if errno == ENOENT {
                holder = 0
            } else {
                throw Self.failure(errno, file)
            }
        }
        // Not left to the system, which finds a second set of bytes at "file/..namedfork/rsrc" that no list shows.
        if inFile { throw Self.failure(ENOTDIR, file) }
        return file
    }

    private static func isFolder(_ path: String) -> Bool {
        var info = stat()
        return lstat(path, &info) == 0 && info.st_mode & S_IFMT == S_IFDIR
    }

    /// The folder that holds a file or folder.
    private static func parent(_ path: String) -> String {
        String(decoding: path.utf8[..<path.utf8.lastIndex(of: UInt8(ascii: "/"))!], as: UTF8.self)
    }

    /// Runs a system call, again when a signal interrupted it, and throws its failure.
    @discardableResult
    private static func call<Answer: SignedInteger>(_ what: String, _ run: () -> Answer) throws -> Answer {
        while true {
            let answer = run()
            if answer >= 0 { return answer }
            if errno != EINTR { throw failure(errno, what) }
        }
    }

    /// The codes the file layer reads (ERRORS in device-files.ts); any other answers EIO, and a full quota ENOSPC.
    private static let codes: [Int32: String] = [
        EACCES: "EACCES", EDQUOT: "ENOSPC", EEXIST: "EEXIST", EINVAL: "EINVAL", EISDIR: "EISDIR", ENOENT: "ENOENT",
        ENOSPC: "ENOSPC", ENOTDIR: "ENOTDIR", ENOTEMPTY: "ENOTEMPTY", EPERM: "EPERM", EROFS: "EROFS",
    ]

    private static func failure(_ number: Int32, _ what: String) -> Failure {
        Failure(code: codes[number] ?? "EIO", message: "\(what): \(reason(number))")
    }

    private static func reason(_ number: Int32) -> String { String(cString: strerror(number)) }
}
