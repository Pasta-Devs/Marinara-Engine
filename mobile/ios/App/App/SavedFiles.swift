import EngineCore
import UIKit
import WebKit
#if DEBUG
import CryptoKit
#endif

/// Files the Engine's page downloads. WebKit, or the app itself for the Engine on this phone (InterfaceScheme), writes
/// each into a folder of its own in the app's temporary folder, then the app hands it to the system's save dialog, where
/// the user picks where it goes. The temporary copy is deleted afterwards whether the user saved it or not, so nothing is
/// kept without the user.
final class SavedFiles: NSObject, WKDownloadDelegate, UIDocumentPickerDelegate, InterfaceSaves {
    private unowned let engine: EngineViewController
    private var destinations: [ObjectIdentifier: URL] = [:]
    private var downloads: [WKDownload] = []
    /// Files the Engine on this phone is writing.
    private var writing: Set<URL> = []
    /// Whole files that wait for the save dialog.
    private var whole: [URL] = []
    private var showing: URL?
    private var closed = false
    private static let folder = FileManager.default.temporaryDirectory.appendingPathComponent("Saves", isDirectory: true)
    #if DEBUG
    /// Each file that reached the save dialog, for the checks: its name, size, SHA-256 and place.
    static var reached: [[String: Any]] = []
    #endif

    init(engine: EngineViewController) {
        self.engine = engine
    }

    /// Deletes what the last run left behind: the files of an app that ended with a save dialog or a share sheet open,
    /// and WebKit's own copy of every file that a person picked for the page, which it never deletes. WebKit keeps the
    /// files of a share and of a pick in folders beside the app's own. Call it at launch, before there is a page.
    static func deleteLeftovers() {
        let temporary = FileManager.default.temporaryDirectory
        let left = (try? FileManager.default.contentsOfDirectory(atPath: temporary.path)) ?? []
        for name in left where [folder.lastPathComponent, "WKFileShare", "WKFileUploadPanel"].contains(where: name.hasPrefix) {
            try? FileManager.default.removeItem(at: temporary.appendingPathComponent(name))
        }
    }

    func track(_ download: WKDownload) {
        download.delegate = self
        downloads.append(download)
    }

    /// Stops what is still downloading and deletes the temporary copies.
    func close() {
        closed = true
        downloads.forEach { $0.cancel(nil) }
        downloads = []
        for file in Array(destinations.values) + writing + whole + [showing].compactMap({ $0 }) { remove(file) }
        destinations = [:]
        writing = []
        whole = []
        showing = nil
    }

    /// Deletes a temporary copy and the folder it has to itself.
    private func remove(_ file: URL) {
        try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
    }

    /// A place for a new file of its own, or nil when there can be none.
    private func place(for name: String) -> URL? {
        let folder = Self.folder.appendingPathComponent(UUID().uuidString, isDirectory: true)
        guard (try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)) != nil
        else { return nil }
        return folder.appendingPathComponent(Self.safeName(name))
    }

    /// A whole file: its save dialog shows once those before it are done.
    private func downloaded(_ file: URL) {
        Trace.note("Downloaded \(file.lastPathComponent)")
        #if DEBUG
        record(file)
        #endif
        whole.append(file)
        showNext()
    }

    private func sayFailed(_ file: URL?, _ why: String) {
        Trace.note("A download failed: \(why)")
        let alert = UIAlertController(
            title: nil,
            message: Strings.saveFailed(file?.lastPathComponent ?? "download"),
            preferredStyle: .alert
        )
        alert.addAction(UIAlertAction(title: Strings.ok, style: .default))
        engine.topmost().present(alert, animated: true)
    }

    // MARK: Files of the Engine on this phone

    func newFile(named name: String) -> URL? {
        guard !closed, let file = place(for: name) else { return nil }
        writing.insert(file)
        return file
    }

    func finished(_ file: URL) {
        guard writing.remove(file) != nil else { return }
        downloaded(file)
    }

    func failed(_ file: URL?, _ why: String) {
        if let file {
            guard writing.remove(file) != nil else { return }
            remove(file)
        }
        if !closed { sayFailed(file, why) }
    }

    // MARK: Files that WebKit downloads

    func download(
        _ download: WKDownload,
        decideDestinationUsing response: URLResponse,
        suggestedFilename: String,
        completionHandler: @escaping (URL?) -> Void
    ) {
        guard !closed else { return completionHandler(nil) }
        // Every download passes here, with the address its answer came from, the last one after any redirect. The
        // app saves nothing from an address it would not start a download from. A refused download is no longer
        // tracked, so it ends without the failure alert.
        guard engine.savesFile(from: response.url) else {
            Trace.note("Refused a download whose answer came from \(Address.shownOrigin(response.url))")
            downloads.removeAll { $0 === download }
            return completionHandler(nil)
        }
        guard let file = place(for: suggestedFilename) else { return completionHandler(nil) }
        destinations[ObjectIdentifier(download)] = file
        #if DEBUG
        Trace.note("Gave WebKit a download destination")
        #endif
        completionHandler(file)
    }

    func download(
        _ download: WKDownload,
        didReceive challenge: URLAuthenticationChallenge,
        completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
    ) {
        engine.respond(to: challenge, completionHandler)
    }

    func downloadDidFinish(_ download: WKDownload) {
        downloads.removeAll { $0 === download }
        guard let file = destinations.removeValue(forKey: ObjectIdentifier(download)), !closed else { return }
        downloaded(file)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        let tracked = downloads.contains { $0 === download }
        downloads.removeAll { $0 === download }
        let file = destinations.removeValue(forKey: ObjectIdentifier(download))
        if let file { remove(file) }
        guard !closed, tracked else { return }
        sayFailed(file, "\((error as NSError).domain) \((error as NSError).code)")
    }

    // MARK: The save dialog

    /// The save dialog, one file at a time.
    private func showNext() {
        guard showing == nil, !closed, !whole.isEmpty else { return }
        let file = whole.removeFirst()
        showing = file
        present(file, attempt: 1)
    }

    /// The system can drop a presentation without telling the app (the simulator did, right after another save dialog
    /// closed), and the file would then wait for good, with every later one behind it. So when its dialog is not up a
    /// second later and the file still waits, the app presents it again, ten times at most, then gives the file up.
    /// While another picker is up or going away (the last save dialog, or the page's file input), the app waits for it
    /// first, a second at a time, without counting a try.
    private func present(_ file: URL, attempt: Int) {
        guard !closed, showing == file else { return }
        guard !(engine.topmost() is UIDocumentPickerViewController) else {
            DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in self?.present(file, attempt: attempt) }
            return
        }
        let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
        picker.delegate = self
        let name = file.lastPathComponent
        Trace.note(attempt == 1 ? "Showed the save dialog for \(name)" : "Showed the save dialog again")
        engine.topmost().present(picker, animated: true)
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self, weak picker] in
            guard let self, !closed, showing == file, picker?.presentingViewController == nil else { return }
            guard attempt < 10 else {
                Trace.note("The save dialog did not show for \(file.lastPathComponent)")
                remove(file)
                showing = nil
                return showNext()
            }
            present(file, attempt: attempt + 1)
        }
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        done(saved: true)
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        done(saved: false)
    }

    private func done(saved: Bool) {
        if let showing {
            Trace.note(saved ? "Saved \(showing.lastPathComponent)" : "Cancelled saving \(showing.lastPathComponent)")
            remove(showing)
        }
        showing = nil
        showNext()
    }

    /// The name a file is saved under, by the Android app's rules (SavedFile.safeName): control characters, separators
    /// and the characters other systems refuse in a name become "_", and leading dots and spaces go, so a name cannot
    /// point into another folder. At most 120 characters, keeping an extension of up to 16.
    static func safeName(_ name: String) -> String {
        let refused = Set("/\\:*?\"<>|".unicodeScalars)
        var safe = String(String.UnicodeScalarView(name.unicodeScalars.map { scalar in
            scalar.value < 0x20 || scalar.value == 0x7f || refused.contains(scalar) ? "_" : scalar
        })).trimmingCharacters(in: .whitespacesAndNewlines)
        while let first = safe.first, first == "." || first.isWhitespace { safe.removeFirst() }
        if safe.isEmpty { safe = "download" }
        let characters = Array(safe)
        if characters.count > 120 {
            let dot = characters.lastIndex(of: ".")
            let ext = dot.flatMap { $0 > 0 && characters.count - $0 <= 16 ? String(characters[$0...]) : nil } ?? ""
            safe = String(characters.prefix(120 - ext.count)) + ext
        }
        return safe
    }

    #if DEBUG
    private func record(_ file: URL) {
        guard let data = try? Data(contentsOf: file, options: .mappedIfSafe) else { return }
        let hash = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
        Self.reached.append(["name": file.lastPathComponent, "size": data.count, "sha256": hash, "path": file.path])
    }
    #endif
}
