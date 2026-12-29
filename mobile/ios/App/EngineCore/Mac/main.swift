import AppKit
import CryptoKit
import WebKit

// The core's page, its files and its HTTP on a Mac, without Xcode or a simulator, for the --mac form of
// mobile/scripts/ios-device-files.mjs, ios-http.mjs and ios-interface.mjs. They compile this file with
// Sources/EngineCore/ (swiftc, one module, DEBUG), start it with MARINARA_DRIVER_PORT and MARINARA_FOLDER (the folder
// that stands in for engine/), and drive it over the same requests as the app on the simulator. WebKit, the scheme
// handlers, the relay and the plugins are the iPhone's; the window is a Mac's, off the screen. No part of the app: the
// package does not build it.
@available(macOS 14.4, *)
@MainActor
enum Host {
    static let settings = ProcessInfo.processInfo.environment
    static let window = NSWindow(
        contentRect: NSRect(x: -4000, y: -4000, width: 400, height: 800), styleMask: .borderless, backing: .buffered,
        defer: false)
    /// MARINARA_ANCHOR: the authority of the HTTP check's certificates, as DER. A Mac's keychain is not the check's to
    /// change. The app hands the plugin none.
    static let anchors = [settings["MARINARA_ANCHOR"]].compactMap { $0 }.map { file in
        SecCertificateCreateWithData(nil, FileManager.default.contents(atPath: file)! as CFData)!
    }
    static let files = DeviceFilesPlugin(folder: URL(fileURLWithPath: settings["MARINARA_FOLDER"]!))
    static let http = HostHttpPlugin(anchors: anchors)
    static let secrets = SecretsPlugin(
        store: StoreFile(url: URL(fileURLWithPath: settings["MARINARA_FOLDER"]! + "-keychain")),
        folder: URL(fileURLWithPath: settings["MARINARA_FOLDER"]!))
    static let driver = CoreDriver(
        files: files, http: http, secrets: secrets, own: nil, note: note, show: { window.contentView = $0.webView })

    /// The interface on the core, from what the build put in the app (MARINARA_APP, the folder with core/ and interface/).
    static var shown: InterfaceView?
    static let interface = InterfaceDriver(
        make: {
            guard let app = settings["MARINARA_APP"].map({ URL(fileURLWithPath: $0, isDirectory: true) }) else { return nil }
            return LocalEngine(
                files: .init(
                    core: app.appendingPathComponent("core"), interface: app.appendingPathComponent("interface"),
                    cookies: URL(fileURLWithPath: settings["MARINARA_FOLDER"]! + "-cookies.plist")),
                plugins: [files, http, secrets], note: note)
        },
        show: { engine in
            shown?.engine.close()
            engine.onStopped = { note("STOPPED \($0)") }
            let view = InterfaceView(engine)
            shown = view
            let screen = NSView(frame: window.contentLayoutRect)
            window.contentView = screen
            for part in [engine.coreView, view.webView] {
                // The window is off the screen, where WebKit would draw no frame of a page and let it nap.
                part.setValue(false, forKey: "windowOcclusionDetectionEnabled")
                part.frame = screen.bounds
                screen.addSubview(part)
            }
            engine.start()
        },
        view: { shown?.webView })

    static let server = DriverServer(port: settings["MARINARA_DRIVER_PORT"]!) { method, path, input, reply in
        if path.hasPrefix("/interface/") { return interface.answer(method, path, input, reply) }
        if path == "/state" { return reply(200, ["reached": InterfaceView.reached]) }
        driver.answer(method, path, input, reply)
    }

    static func note(_ line: String) { print("[app] \(line)") }

    static func run() {
        setvbuf(stdout, nil, _IOLBF, 0)
        guard server != nil else { fatalError("No server on that port") }
        NSApplication.shared.setActivationPolicy(.accessory)
        // A check starts with an empty folder, and so with nothing that a client before it left in WebKit's storage.
        if (try? FileManager.default.contentsOfDirectory(atPath: settings["MARINARA_FOLDER"]!))?.isEmpty != false {
            WKWebsiteDataStore.default().removeData(
                ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast) {}
        }
        window.orderBack(nil)
        NSApplication.shared.run()
    }
}

/// Stands in for the keychain: a file beside the Engine's folder. The person's own keychain is not the check's to change.
struct StoreFile: SecretStore {
    let url: URL
    func read() throws -> Data? { FileManager.default.fileExists(atPath: url.path) ? try Data(contentsOf: url) : nil }
    func save(_ secret: Data) throws { try secret.write(to: url) }
}

/// What EngineViewController and SavedFiles are for the interface in the app, as far as a Mac has it: the rule for where
/// the page may go, its files, and a new load when its process ends.
@available(macOS 14.4, *)
@MainActor
final class InterfaceView: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, InterfaceSaves {
    /// Each file that was saved: its name, size, SHA-256 and place, as SavedFiles keeps them.
    static var reached: [[String: Any]] = []
    let webView: WKWebView
    let engine: LocalEngine
    private let folder = FileManager.default.temporaryDirectory.appendingPathComponent("ios-interface-\(UUID().uuidString)")
    private var own = true
    private var files: [ObjectIdentifier: URL] = [:]

    init(_ engine: LocalEngine) {
        self.engine = engine
        let configuration = WKWebViewConfiguration()
        engine.attach(to: configuration)
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        engine.saves = self
        engine.whenGuarded { [webView] in webView.load(URLRequest(url: URL(string: engine.origin + "/")!)) }
    }

    func webView(
        _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if let policy = engine.decide(action, byApp: own) { return decisionHandler(policy) }
        if action.shouldPerformDownload { return decisionHandler(.download) }
        decisionHandler(action.targetFrame?.isMainFrame == false ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) { own = false }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        own = true
        webView.reload()
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(
        _ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
        completionHandler: @escaping (URL?) -> Void
    ) {
        let file = newFile(named: suggestedFilename)
        files[ObjectIdentifier(download)] = file
        completionHandler(file)
    }

    func downloadDidFinish(_ download: WKDownload) {
        if let file = files.removeValue(forKey: ObjectIdentifier(download)) { finished(file) }
    }

    func newFile(named name: String) -> URL? {
        let place = folder.appendingPathComponent(UUID().uuidString)
        try? FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
        return place.appendingPathComponent(name.replacingOccurrences(of: ":", with: "_"))
    }

    func finished(_ file: URL) {
        guard let data = try? Data(contentsOf: file, options: .mappedIfSafe) else { return }
        let hash = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
        Self.reached.append(["name": file.lastPathComponent, "size": data.count, "sha256": hash, "path": file.path])
    }

    func failed(_ file: URL?, _ why: String) {
        Host.note("A save failed: \(why)")
    }
}

MainActor.assumeIsolated {
    guard #available(macOS 14.4, *) else { fatalError("The core needs macOS 14.4") }
    Host.run()
}
