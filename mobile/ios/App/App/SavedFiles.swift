import UIKit
import WebKit
#if DEBUG
import CryptoKit
#endif

/// Files the Engine's page downloads. WebKit writes each into a folder of its own in the app's temporary folder, then
/// the app hands it to the system's save dialog, where the user picks where it goes. The temporary copy is deleted
/// afterwards whether the user saved it or not, so nothing is kept without the user.
final class SavedFiles: NSObject, WKDownloadDelegate, UIDocumentPickerDelegate {
    private unowned let engine: EngineViewController
    private var destinations: [ObjectIdentifier: URL] = [:]
    private var downloads: [WKDownload] = []
    private var finished: [URL] = []
    private var showing: URL?
    private var closed = false
    #if DEBUG
    /// Each file that reached the save dialog, for the UI test: its name, size and SHA-256.
    static var reached: [[String: Any]] = []
    #endif

    init(engine: EngineViewController) {
        self.engine = engine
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
        for file in Array(destinations.values) + finished + [showing].compactMap({ $0 }) {
            try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
        }
        destinations = [:]
        finished = []
        showing = nil
    }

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
        let folder = FileManager.default.temporaryDirectory
            .appendingPathComponent("Saves", isDirectory: true)
            .appendingPathComponent(UUID().uuidString, isDirectory: true)
        guard (try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)) != nil
        else { return completionHandler(nil) }
        let file = folder.appendingPathComponent(Self.safeName(suggestedFilename))
        destinations[ObjectIdentifier(download)] = file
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
        Trace.note("Downloaded \(file.lastPathComponent)")
        #if DEBUG
        record(file)
        #endif
        finished.append(file)
        showNext()
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        let tracked = downloads.contains { $0 === download }
        downloads.removeAll { $0 === download }
        let file = destinations.removeValue(forKey: ObjectIdentifier(download))
        if let file { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
        guard !closed, tracked else { return }
        Trace.note("A download failed: \((error as NSError).domain) \((error as NSError).code)")
        let alert = UIAlertController(
            title: nil,
            message: Strings.saveFailed(file?.lastPathComponent ?? "download"),
            preferredStyle: .alert
        )
        alert.addAction(UIAlertAction(title: Strings.ok, style: .default))
        engine.topmost().present(alert, animated: true)
    }

    /// The save dialog, one file at a time.
    private func showNext() {
        guard showing == nil, !closed, !finished.isEmpty else { return }
        let file = finished.removeFirst()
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
                try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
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
            try? FileManager.default.removeItem(at: showing.deletingLastPathComponent())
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
        guard let data = try? Data(contentsOf: file) else { return }
        let hash = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
        Self.reached.append(["name": file.lastPathComponent, "size": data.count, "sha256": hash])
    }
    #endif
}
