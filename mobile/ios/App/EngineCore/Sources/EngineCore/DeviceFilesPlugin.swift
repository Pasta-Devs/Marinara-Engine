import Foundation

/// The Engine's files (DeviceFiles) for the core's page. mobile/core/ios-files.mjs is its page half.
///
/// A call is a POST to marinara-core://app/files/<call>, named as in the contract (DeviceFileBackend in
/// packages/server/src/platform-web/device-files.ts). The address carries its fields, each through encodeURIComponent:
/// path, to, position, length and size. The body of write and writePart is the file's bytes, and nothing else; length
/// says how many, since WebKit hands a scheme handler no bytes for some kinds of body, and a write that took those for
/// an empty file would wipe the old one. The answer to a call that is done has status 200, and for list, read and
/// readPart the bytes as its body. A call that failed answers 400 with {"error": Node's code, "message"}. Numbers are
/// checked before the path.
public final class DeviceFilesPlugin: CorePlugin {
    /// The app's one storage, in its Application Support folder: the system keeps that folder until the app is deleted,
    /// takes it into the phone's backup, and shows it in no other app.
    public static let app = DeviceFilesPlugin(folder: appFolder)
    static let appFolder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("engine")

    public let name = "files"
    /// Calls take effect one at a time in the order they arrive, from every page the app loads.
    private let queue = DispatchQueue(label: "net.marinaraengine.app.files", qos: .userInitiated, autoreleaseFrequency: .workItem)
    private let files: DeviceFiles
    private var opened = false
    /// Whether the storage had no room for the last change. The app says so when the Engine does not run. Main thread.
    public private(set) var isFull = false
    /// The same on the plugin's queue.
    private var full = false {
        didSet {
            guard full != oldValue else { return }
            DispatchQueue.main.async { [full] in self.isFull = full }
        }
    }

    /// Opens the storage in `folder`, on the plugin's queue: every call waits for it, and tries again when it failed.
    public init(folder: URL) {
        files = DeviceFiles(folder: folder)
        queue.async { [self] in try? open() }
    }

    private func open() throws {
        guard !opened else { return }
        do {
            #if DEBUG
            if let openFails { throw DeviceFiles.Failure(code: openFails, message: "a check said so") }
            #endif
            try files.open()
            opened = true
        } catch {
            let failure = error as? DeviceFiles.Failure
            let code = failure?.code ?? ((error as? CocoaError)?.code == .fileWriteOutOfSpace ? "ENOSPC" : "EIO")
            full = code == "ENOSPC"
            throw DeviceFiles.Failure(
                code: code, message: "The app's data folder could not be opened: \(failure?.message ?? error.localizedDescription)")
        }
    }

    public func answer(_ request: CoreRequest, _ reply: CoreReply) {
        queue.async { [self] in
            let reads = ["list", "read", "readPart"].contains(request.call)
            do {
                let answer = try run(request)
                if !reads { full = false }
                reply.send(200, ["Content-Type": "application/octet-stream"], answer)
            } catch {
                let failure = error as? DeviceFiles.Failure ?? DeviceFiles.Failure(code: "EIO", message: "\(error)")
                if !reads { full = failure.code == "ENOSPC" }
                let message = failure.message.replacingOccurrences(of: files.root + "/", with: "")
                let body = (try? JSONEncoder().encode(["error": failure.code, "message": message])) ?? Data()
                reply.send(400, ["Content-Type": "application/json"], body)
            }
        }
    }

    private func run(_ request: CoreRequest) throws -> Data {
        try open()
        func whole(_ name: String) throws -> Int64 {
            guard let number = request.whole(name) else {
                throw DeviceFiles.Failure(code: "EINVAL", message: "The \(name) is not a whole number from 0 to 2^53 - 1")
            }
            return number
        }
        func contents() throws -> Data {
            guard try Int64(request.body.count) == whole("length") else {
                throw DeviceFiles.Failure(code: "EIO", message: "The request did not bring all of its bytes")
            }
            return request.body
        }
        let path = request.text("path")
        switch request.call {
        case "list": return try files.list()
        case "read": return try files.read(path)
        case "readPart": return try files.readPart(path, position: whole("position"), length: whole("length"))
        case "write": try files.write(path, contents())
        case "writePart": try files.writePart(path, position: whole("position"), contents())
        case "setSize": try files.setSize(path, size: whole("size"))
        case "sync": try files.sync(path)
        case "remove": try files.remove(path)
        case "rename": try files.rename(path, to: request.text("to"))
        case "copy": try files.copy(path, to: request.text("to"))
        case "makeFolder": try files.makeFolder(path)
        default: throw DeviceFiles.Failure(code: "EINVAL", message: "No call named \(request.call)")
        }
        return Data()
    }

    #if DEBUG
    /// For the check: where the data is.
    var folder: String { files.root }

    /// The code every call answers with for the check, as when the data folder cannot be opened.
    private var openFails: String?

    /// For the check: whether a folder's sync fails, whether a write pauses in the middle, and the code with which the
    /// data folder cannot be opened, from the next call on.
    func misbehave(folderSyncFails: Bool, pausesWrites: Bool, openFails: String?, done: @escaping () -> Void) {
        queue.async { [self] in
            files.folderSyncFails = folderSyncFails
            files.pausesWrites = pausesWrites
            self.openFails = openFails
            if openFails != nil { opened = false }
            DispatchQueue.main.async(execute: done)
        }
    }
    #endif
}
