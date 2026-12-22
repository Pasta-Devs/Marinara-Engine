#if DEBUG
import Darwin
import UIKit
import WebKit

// MEASUREMENT ONLY (#11270, not for merge; the pull request is closed once its numbers are read). The relay spike:
// a stand-in for the Engine core's page in a web view of its own (marinara-core://app, mobile/relay-spike-ios/web/),
// and the interface in a second web view laid over it, with none of the app's channels. A relay carries the
// interface's requests to the core page: A, a scheme handler (marinara-ui://app), or B, a server on 127.0.0.1. D shows
// a page straight from the runner, for scale. Started only by MARINARA_RELAY_SPIKE=A|B|D in a debug build's launch
// environment; mobile/relay-spike-ios/run.mjs drives it on CI's simulator through the control endpoint below, on
// MARINARA_DRIVER_PORT:
//
//   POST /js     {"target": "ui" | "core", "script": "<a function body>", "timeoutMs": n}
//   GET  /state?since=n   the app's facts and its log from entry n
//   POST /cmd    {"cmd": "...", ...}   see command(_:_:)
//
// Other launch settings: MARINARA_SPIKE_BACKEND=made|engine, MARINARA_SPIKE_ENGINE (the Engine on the runner),
// MARINARA_SPIKE_PORT (B's first port), MARINARA_SPIKE_GUARD=0 (B without the content rule list),
// MARINARA_SPIKE_URL (D's page), MARINARA_SPIKE_DOWNLINK=scheme|eval, MARINARA_SPIKE_BGTASK=1,
// MARINARA_SPIKE_OBSERVE=1 (web/observe.js in the interface's page), MARINARA_SPIKE_SHIM=0 (A without its body shim).
final class RelaySpike: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    enum Mode: String { case a = "A", b = "B", d = "D" }

    static func controllerIfAsked() -> RelaySpike? {
        let env = ProcessInfo.processInfo.environment
        guard let raw = env["MARINARA_RELAY_SPIKE"], let mode = Mode(rawValue: raw) else { return nil }
        return RelaySpike(mode: mode, env: env)
    }

    let mode: Mode
    let env: [String: String]
    let backend: String
    let link: CoreLink
    private(set) var coreScheme: CoreScheme?
    private var messages: SpikeMessages?
    private(set) var core: WKWebView?
    private(set) var ui: WKWebView!
    private var schemeRelay: SpikeSchemeRelay?
    private var loopback: SpikeLoopback?
    private var control: SpikeListener?
    private var events: [[String: Any]] = []
    private var uiOrigin = ""
    private var uiLoadAt: Double = 0
    private var uiFinishedAt: Double = 0
    private var coreLoadAt: Double = 0
    private var coreLoads = 0
    private var heartbeat: [Double] = []
    private var backgroundTask: UIBackgroundTaskIdentifier = .invalid
    private var useBackgroundTask: Bool
    private var coreLayout = "covered"
    private var guardOn: Bool
    private var guardState = "off"
    private var downloads = 0
    private var downloadFiles: [ObjectIdentifier: URL] = [:]
    private var observers: [NSObjectProtocol] = []

    init(mode: Mode, env: [String: String]) {
        self.mode = mode
        self.env = env
        backend = env["MARINARA_SPIKE_BACKEND"] ?? "made"
        link = CoreLink(downMode: env["MARINARA_SPIKE_DOWNLINK"] ?? "scheme")
        useBackgroundTask = env["MARINARA_SPIKE_BGTASK"] == "1"
        guardOn = mode == .b && env["MARINARA_SPIKE_GUARD"] != "0"
        super.init(nibName: nil, bundle: nil)
        link.note = { [weak self] t, extra in self?.note(t, extra) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    // MARK: Facts

    static func now() -> Double { Date().timeIntervalSince1970 * 1000 }

    /// The app process's own footprint, as iOS counts it against the app's memory limit.
    static func footprintMiB() -> Double {
        var info = task_vm_info_data_t()
        var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<integer_t>.size)
        let result = withUnsafeMutablePointer(to: &info) { pointer in
            pointer.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
                task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
            }
        }
        return result == KERN_SUCCESS ? (Double(info.phys_footprint) / 1_048_576 * 10).rounded() / 10 : -1
    }

    /// When this process started, in milliseconds since 1970.
    static func processStart() -> Double {
        var info = kinfo_proc()
        var size = MemoryLayout<kinfo_proc>.stride
        var name: [Int32] = [CTL_KERN, KERN_PROC, KERN_PROC_PID, getpid()]
        guard sysctl(&name, 4, &info, &size, nil, 0) == 0 else { return 0 }
        let start = info.kp_proc.p_un.__p_starttime
        return Double(start.tv_sec) * 1000 + Double(start.tv_usec) / 1000
    }

    /// The process that runs a web view's page (WebKit's private _webProcessIdentifier), or 0.
    static func pid(of webView: WKWebView?) -> Int {
        guard let webView, webView.responds(to: NSSelectorFromString("_webProcessIdentifier")) else { return 0 }
        return (webView.value(forKey: "_webProcessIdentifier") as? NSNumber)?.intValue ?? 0
    }

    func note(_ t: String, _ extra: [String: Any] = [:]) {
        var entry = extra
        entry["t"] = t
        entry["at"] = Self.now()
        events.append(entry)
        if events.count > 20_000 { events.removeFirst(5_000) }
        entry["pid"] = Int(getpid())
        if t != "nav", JSONSerialization.isValidJSONObject(entry), let line = try? JSONSerialization.data(withJSONObject: entry) {
            try? Self.eventFile?.write(contentsOf: line + Data("\n".utf8))
        }
    }

    /// The log in a file of the app's own as well (tmp/relay-spike-events.jsonl in its data container), which the
    /// workflow copies from the runner: it outlives an app that iOS ends, where the control endpoint cannot answer.
    private static let eventFile: FileHandle? = {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("relay-spike-events.jsonl")
        if !FileManager.default.fileExists(atPath: url.path) {
            FileManager.default.createFile(atPath: url.path, contents: nil)
        }
        let handle = try? FileHandle(forWritingTo: url)
        _ = try? handle?.seekToEnd()
        return handle
    }()

    // MARK: Views

    override func loadView() {
        let root = UIView()
        root.backgroundColor = .appBackground
        view = root
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        note("spikeStarted", ["mode": mode.rawValue, "backend": backend, "processStart": Self.processStart()])
        startControl()
        watchLifecycle()
        startWatch()
        Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            guard let self else { return }
            self.heartbeat.append(Self.now())
            if self.heartbeat.count > 1200 { self.heartbeat.removeFirst(300) }
        }
        if mode != .d { makeCore() }
        makeUI()
        switch mode {
        case .a:
            uiOrigin = SpikeSchemeRelay.origin
            loadUI(uiOrigin + "/")
        case .b:
            startLoopback()
        case .d:
            let url = env["MARINARA_SPIKE_URL"] ?? "http://127.0.0.1:7880/"
            uiOrigin = URL(string: url).map { "\($0.scheme ?? "")://\($0.host ?? ""):\($0.port ?? 80)" } ?? ""
            loadUI(url)
        }
    }

    private func fill(_ webView: WKWebView) {
        webView.frame = view.bounds
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    }

    private func makeCore() {
        let configuration = WKWebViewConfiguration()
        // The core page keeps nothing in web storage here; the real core keeps its data in the app's files.
        configuration.websiteDataStore = .nonPersistent()
        let scheme = CoreScheme(link: link, engine: env["MARINARA_SPIKE_ENGINE"] ?? "http://127.0.0.1:7860")
        scheme.note = { [weak self] t, extra in self?.note(t, extra) }
        configuration.setURLSchemeHandler(scheme, forURLScheme: "marinara-core")
        let messages = SpikeMessages(link: link)
        configuration.userContentController.addScriptMessageHandler(messages, contentWorld: .page, name: "spikeBench")
        configuration.userContentController.addScriptMessageHandler(messages, contentWorld: .page, name: "spikeLink")
        let web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = self
        if #available(iOS 16.4, *) { web.isInspectable = true }
        fill(web)
        view.addSubview(web)
        core = web
        coreScheme = scheme
        self.messages = messages
        link.coreWebView = web
        loadCore()
    }

    private func loadCore() {
        guard let core else { return }
        coreLoadAt = Self.now()
        coreLoads += 1
        let query = "backend=\(backend)&downlink=\(link.downMode)&mode=\(mode.rawValue)"
        core.load(URLRequest(url: URL(string: "marinara-core://app/core.html?\(query)")!))
        note("coreLoad", ["n": coreLoads])
    }

    private func makeUI() {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        // For the Engine's real client: a script at the page's start that tells the driver when Home drew and what
        // failed (relay-spike-ios/web/observe.js), since nothing here has Web Inspector.
        var scripts: [String] = []
        if env["MARINARA_SPIKE_OBSERVE"] == "1" { scripts.append("observe.js") }
        // A's body shim (relay-spike-ios/web/body-shim.js): Blob, FormData and stream bodies as an ArrayBuffer.
        if mode == .a, env["MARINARA_SPIKE_SHIM"] != "0" { scripts.append("body-shim.js") }
        for name in scripts {
            guard let folder = Bundle.main.url(forResource: "relay-spike", withExtension: nil),
                  let source = try? String(contentsOf: folder.appendingPathComponent(name), encoding: .utf8)
            else {
                note("scriptMissing", ["name": name])
                continue
            }
            configuration.userContentController.addUserScript(
                WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        if mode == .a {
            let relay = SpikeSchemeRelay(link: link)
            relay.note = { [weak self] t, extra in self?.note(t, extra) }
            configuration.setURLSchemeHandler(relay, forURLScheme: SpikeSchemeRelay.scheme)
            schemeRelay = relay
        }
        let web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = self
        web.uiDelegate = self
        if #available(iOS 16.4, *) { web.isInspectable = true }
        web.isOpaque = false
        web.backgroundColor = .appBackground
        fill(web)
        view.addSubview(web)
        ui = web
    }

    private func loadUI(_ address: String) {
        guard let url = URL(string: address) else { return }
        uiLoadAt = Self.now()
        uiFinishedAt = 0
        ui.load(URLRequest(url: url))
        note("uiLoad", ["url": address])
    }

    // MARK: B

    private func startLoopback() {
        let relay = SpikeLoopback(link: link)
        relay.note = { [weak self] t, extra in self?.note(t, extra) }
        loopback = relay
        let first = UInt16(env["MARINARA_SPIKE_PORT"] ?? "") ?? 47860
        relay.start(first: first, tries: 10) { [weak self] port in
            guard let self else { return }
            guard let port else { return self.note("noPort") }
            self.uiOrigin = "http://127.0.0.1:\(port)"
            let cookie = HTTPCookie(properties: [
                .name: SpikeLoopback.cookieName, .value: relay.secret, .domain: "127.0.0.1", .path: "/",
                HTTPCookiePropertyKey("HttpOnly"): "TRUE", .sameSitePolicy: HTTPCookieStringPolicy.sameSiteStrict,
            ])
            let store = self.ui.configuration.websiteDataStore.httpCookieStore
            self.installGuard(port) {
                guard let cookie else { return self.note("noCookie") }
                store.setCookie(cookie) {
                    self.note("secretSet", ["port": Int(port)])
                    self.loadUI(self.uiOrigin + "/")
                }
            }
        }
    }

    /// B's guard: a content rule list that refuses every loopback address and port but the app's own server, for
    /// every load the page makes (subresources, fetch, frames, WebSocket), beside the navigation check below.
    private func installGuard(_ port: UInt16, _ done: @escaping () -> Void) {
        guard guardOn else {
            guardState = "off"
            return done()
        }
        let block = ["^[a-z+.-]+://127\\.", "^[a-z+.-]+://localhost", "^[a-z+.-]+://[^/]*\\.localhost",
                     "^[a-z+.-]+://\\[", "^[a-z+.-]+://0\\.0\\.0\\.0"]
        var rules: [[String: Any]] = block.map { ["trigger": ["url-filter": $0], "action": ["type": "block"]] }
        for allowed in ["^http://127\\.0\\.0\\.1:\(port)/", "^ws://127\\.0\\.0\\.1:\(port)/"] {
            rules.append(["trigger": ["url-filter": allowed], "action": ["type": "ignore-previous-rules"]])
        }
        let json = String(decoding: SpikeFrame.json(rules), as: UTF8.self)
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "relay-spike-guard-\(port)",
                                                                encodedContentRuleList: json) { [weak self] list, error in
            guard let self else { return }
            if let list {
                self.ui.configuration.userContentController.add(list)
                self.guardState = "on"
            } else {
                self.guardState = "failed: \(error.map { "\($0)" } ?? "unknown")"
            }
            self.note("guard", ["state": self.guardState])
            done()
        }
    }

    private static func loopbackHost(_ host: String?) -> Bool {
        guard let host = host?.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: "[]")) else { return false }
        return host.hasPrefix("127.") || host == "localhost" || host.hasSuffix(".localhost") || host == "::1"
            || host == "0.0.0.0"
    }

    // MARK: Navigation

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard webView === ui else { return decisionHandler(.allow) }
        let url = action.request.url
        let main = action.targetFrame?.isMainFrame ?? true
        note("nav", ["url": String(url?.absoluteString.prefix(160) ?? ""), "main": main])
        if action.shouldPerformDownload { return decisionHandler(.download) }
        if mode == .b, guardOn, Self.loopbackHost(url?.host),
           !(url?.host == "127.0.0.1" && url?.port == Int(loopback?.port ?? 0)) {
            note("guardRefusedNavigation", ["url": url?.absoluteString ?? ""])
            return decisionHandler(.cancel)
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let http = response.response as? HTTPURLResponse
        let address = response.response.url?.absoluteString ?? ""
        let seen = http?.value(forHTTPHeaderField: "Content-Disposition") ?? ""
        let kept = schemeRelay?.dispositions[address] ?? ""
        let disposition = seen.isEmpty ? kept : seen
        if webView === ui, response.isForMainFrame {
            note("navResponse", ["url": String(address.prefix(160)), "class": "\(type(of: response.response))",
                                 "status": http?.statusCode ?? -1, "headers": http?.allHeaderFields.count ?? -1,
                                 "dispositionSeen": seen, "dispositionKept": kept,
                                 "mime": response.response.mimeType ?? "", "canShow": response.canShowMIMEType])
        }
        if webView === ui, disposition.lowercased().hasPrefix("attachment") || !response.canShowMIMEType {
            note("downloadOffered", ["url": response.response.url?.absoluteString ?? "", "main": response.isForMainFrame])
            return decisionHandler(.download)
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        downloads += 1
        let file = FileManager.default.temporaryDirectory.appendingPathComponent("relay-spike-\(downloads)-\(suggestedFilename)")
        try? FileManager.default.removeItem(at: file)
        downloadFiles[ObjectIdentifier(download)] = file
        note("downloadStarted", ["name": suggestedFilename, "from": response.url?.absoluteString ?? ""])
        completionHandler(file)
    }

    func downloadDidFinish(_ download: WKDownload) {
        let file = downloadFiles.removeValue(forKey: ObjectIdentifier(download))
        let data = file.flatMap { try? Data(contentsOf: $0) }
        note("downloadFinished", ["name": file?.lastPathComponent ?? "", "size": data?.count ?? -1,
                                  "text": data.map { String(decoding: $0.prefix(80), as: UTF8.self) } ?? ""])
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        note("downloadFailed", ["error": "\(error)"])
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if webView === ui {
            uiFinishedAt = Self.now()
            note("uiFinished", ["url": webView.url?.absoluteString ?? ""])
        } else {
            note("coreFinished", [:])
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        note(webView === ui ? "uiFailed" : "coreFailed", ["error": "\(error)"])
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        note(webView === ui ? "uiFailed" : "coreFailed", ["error": "\(error)"])
    }

    /// iOS (or the driver) ended a page's process. The core page is loaded again at once; so is the interface.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if webView === core {
            note("coreTerminated", ["pending": link.open])
            link.reset("the core page's process ended")
            loadCore()
        } else {
            note("uiTerminated", [:])
            uiLoadAt = Self.now()
            if webView.url == nil { loadUI(uiOrigin + "/") } else { webView.reload() }
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        note("newWindowRefused", ["url": action.request.url?.absoluteString ?? ""])
        return nil
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        note("alert", ["message": String(message.prefix(200))])
        completionHandler()
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        completionHandler(false)
    }

    // MARK: The app in the background

    private func watchLifecycle() {
        let center = NotificationCenter.default
        let names: [(Notification.Name, String)] = [
            (UIApplication.didEnterBackgroundNotification, "didEnterBackground"),
            (UIApplication.willEnterForegroundNotification, "willEnterForeground"),
            (UIApplication.didBecomeActiveNotification, "didBecomeActive"),
            (UIApplication.willResignActiveNotification, "willResignActive"),
            (UIApplication.protectedDataWillBecomeUnavailableNotification, "protectedDataWillBecomeUnavailable"),
            (UIApplication.protectedDataDidBecomeAvailableNotification, "protectedDataDidBecomeAvailable"),
            (UIApplication.didReceiveMemoryWarningNotification, "memoryWarning"),
        ]
        for (name, label) in names {
            observers.append(center.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
                self?.lifecycle(label)
            })
        }
    }

    /// Whether the app's process ran and its main thread answered, read from a queue of its own: a gap in this queue's
    /// ticks means the process was suspended; a late answer from the main thread means something held it. (The first
    /// run's life job could not tell the two apart: the control endpoint went quiet under a background task in A.)
    private var watch: DispatchSourceTimer?

    private func startWatch() {
        let timer = DispatchSource.makeTimerSource(queue: DispatchQueue(label: "relay-spike.watch"))
        var last = Self.now()
        timer.schedule(deadline: .now() + 0.5, repeating: 0.5)
        timer.setEventHandler { [weak self] in
            let at = Self.now()
            let gap = at - last
            last = at
            DispatchQueue.main.async {
                guard let self else { return }
                let lag = Self.now() - at
                if gap > 2000 { self.note("processPaused", ["ms": gap.rounded(), "until": at]) }
                if lag > 1000 { self.note("mainHeld", ["ms": lag.rounded(), "from": at]) }
                self.watchTicks += 1
                if self.watchTicks % 10 == 0 { self.noteStale() }
            }
        }
        timer.resume()
        watch = timer
    }

    private var watchTicks = 0
    private var staleNoted = Set<UInt32>()

    /// Logs once each exchange that has been open for 10 s, with where it stands (and B's connections), so that a
    /// request that never ends shows where it stopped.
    private func noteStale() {
        for exchange in link.exchangesOpen(longerThan: 10_000) where staleNoted.insert(exchange.id).inserted {
            var facts = exchange.facts
            if let loopback { facts["connections"] = loopback.connectionStates }
            note("staleExchange", facts)
        }
    }

    private func lifecycle(_ label: String) {
        var extra: [String: Any] = ["listener": loopback?.listenerState ?? "none",
                                    "connections": loopback?.openConnections ?? 0]
        if label == "didEnterBackground" {
            extra["backgroundTimeRemaining"] = UIApplication.shared.backgroundTimeRemaining
            if useBackgroundTask, backgroundTask == .invalid {
                backgroundTask = UIApplication.shared.beginBackgroundTask(withName: "relay-spike") { [weak self] in
                    guard let self else { return }
                    self.note("backgroundTaskExpired", ["listener": self.loopback?.listenerState ?? "none"])
                    UIApplication.shared.endBackgroundTask(self.backgroundTask)
                    self.backgroundTask = .invalid
                }
                extra["backgroundTask"] = backgroundTask != .invalid
            }
        }
        if label == "willEnterForeground" {
            if backgroundTask != .invalid {
                UIApplication.shared.endBackgroundTask(backgroundTask)
                backgroundTask = .invalid
            }
            // TN2277: iOS may take a listening socket away while the app is suspended. Listen again if it did.
            if let loopback, loopback.listenerState.contains("failed") || loopback.listenerState.contains("cancelled") {
                loopback.restart { _ in }
            }
        }
        note(label, extra)
    }

    // MARK: The control endpoint

    private func startControl() {
        guard let text = env["MARINARA_DRIVER_PORT"], let port = UInt16(text) else { return }
        let listener = SpikeListener(port: port) { [weak self] connection, head in
            connection.readAll { body in self?.controlRequest(connection, head, body) }
        }
        listener.onState = { [weak self] state in self?.note("controlListener", ["state": state]) }
        listener.start(reuse: true) { [weak self] error in
            self?.note("controlListening", ["port": Int(port), "error": error.map { "\($0)" } ?? ""])
        }
        control = listener
    }

    private func answer(_ connection: SpikeConnection, _ value: [String: Any], status: Int = 200) {
        let json = JSONSerialization.isValidJSONObject(value) ? value : ["value": String(describing: value)]
        let body = (try? JSONSerialization.data(withJSONObject: json)) ?? Data("{}".utf8)
        connection.reply(status: status, headers: [("Content-Type", "application/json")], body: body)
    }

    private func controlRequest(_ connection: SpikeConnection, _ head: SpikeHead, _ body: Data) {
        let input = (try? JSONSerialization.jsonObject(with: body)) as? [String: Any] ?? [:]
        switch (head.method, head.path) {
        case ("GET", "/state"):
            let since = URLComponents(string: head.target)?.queryItems?.first { $0.name == "since" }?.value
            answer(connection, state(since: Int(since ?? "") ?? 0))
        case ("POST", "/js"):
            let target = input["target"] as? String == "core" ? core : ui
            guard let web = target, let script = input["script"] as? String else {
                return answer(connection, ["error": "no such page"], status: 404)
            }
            var answered = false
            let timeout = (input["timeoutMs"] as? Double ?? 60_000) / 1000
            DispatchQueue.main.asyncAfter(deadline: .now() + timeout) { [weak self] in
                guard !answered else { return }
                answered = true
                self?.answer(connection, ["error": "timeout"])
            }
            web.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { [weak self] result in
                guard !answered else { return }
                answered = true
                switch result {
                case let .success(value):
                    self?.answer(connection, ["value": Self.plain(value)])
                case let .failure(error):
                    let message = (error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription
                    self?.answer(connection, ["error": "\(message)"])
                }
            }
        case ("POST", "/cmd"):
            command(input) { [weak self] value in self?.answer(connection, value) }
        default:
            answer(connection, ["error": "no such request"], status: 404)
        }
    }

    /// A value from a page, made safe for JSON.
    private static func plain(_ value: Any) -> Any {
        if JSONSerialization.isValidJSONObject(["v": value]) { return value }
        if value is NSNull { return NSNull() }
        return String(describing: value)
    }

    private func state(since: Int) -> [String: Any] {
        let gaps = zip(heartbeat.dropFirst(), heartbeat).map { $0 - $1 }.filter { $0 > 1500 }.map { $0.rounded() }
        let start = min(max(0, since), events.count)
        return [
            "mode": mode.rawValue, "backend": backend, "uiOrigin": uiOrigin, "uiURL": ui?.url?.absoluteString ?? "",
            "coreURL": core?.url?.absoluteString ?? "", "port": Int(loopback?.port ?? 0), "secret": loopback?.secret ?? "",
            "taken": loopback?.taken ?? [], "guard": guardState, "uiPid": Self.pid(of: ui), "corePid": Self.pid(of: core),
            "appPid": Int(getpid()), "footprintMiB": Self.footprintMiB(), "processStart": Self.processStart(),
            "uiLoadAt": uiLoadAt, "uiFinishedAt": uiFinishedAt, "coreLoadAt": coreLoadAt, "coreReadyAt": link.readyAt,
            "coreReady": link.ready, "downMode": link.downMode, "open": link.open, "framesDown": link.framesDown,
            "framesUp": link.framesUp, "stale": link.stale, "connectionStates": loopback?.connectionStates ?? [],
            "listener": loopback?.listenerState ?? "none",
            "connections": loopback?.openConnections ?? 0, "refused": loopback?.refused ?? 0,
            "answered": loopback?.answered ?? 0, "schemeStarted": schemeRelay?.started ?? 0,
            "jar": schemeRelay?.jar.map { ["name": $0.name, "httpOnly": $0.httpOnly] } ?? [],
            "passStarted": coreScheme?.pass.started ?? 0, "benchUpBytes": coreScheme?.benchUpBytes ?? 0,
            "messageUpBytes": messages?.upBytes ?? 0, "heartbeatGapsMs": gaps, "coreLayout": coreLayout,
            "appState": UIApplication.shared.applicationState.rawValue, "backgroundTask": useBackgroundTask,
            "events": Array(events[start...]), "eventCount": events.count, "now": Self.now(),
        ]
    }

    /// The driver's commands.
    private func command(_ input: [String: Any], _ done: @escaping ([String: Any]) -> Void) {
        let cmd = input["cmd"] as? String ?? ""
        switch cmd {
        case "coreLayout":
            guard let core else { return done(["error": "no core page"]) }
            let value = input["v"] as? String ?? "covered"
            core.isHidden = false
            core.alpha = 1
            if core.superview == nil { view.insertSubview(core, at: 0) }
            fill(core)
            switch value {
            case "hidden": core.isHidden = true
            case "removed": core.removeFromSuperview()
            case "tiny": core.frame = CGRect(x: 0, y: 0, width: 1, height: 1)
            case "alpha0": core.alpha = 0
            default: break
            }
            coreLayout = value
            note("coreLayout", ["v": value, "inWindow": core.window != nil])
            done(["v": value, "inWindow": core.window != nil])
        case "killCore", "killUI":
            let target = cmd == "killCore" ? core : ui
            let kill = NSSelectorFromString("_killWebContentProcess")
            guard let web = target, web.responds(to: kill) else { return done(["error": "cannot end that process"]) }
            note(cmd, ["pid": Self.pid(of: web)])
            web.perform(kill)
            done(["killed": true, "at": Self.now()])
        case "reloadCore":
            link.reset("the core page reloads")
            loadCore()
            done(["at": coreLoadAt])
        case "loadUI":
            loadUI(input["url"] as? String ?? uiOrigin + "/")
            done(["at": uiLoadAt])
        case "bgTask":
            useBackgroundTask = input["on"] as? Bool ?? false
            done(["on": useBackgroundTask])
        case "stopServer":
            loopback?.stop(closeConnections: input["close"] as? Bool ?? true)
            done(["stopped": true])
        case "restartServer":
            guard let loopback else { return done(["error": "no server"]) }
            loopback.restart { ok in done(["ok": ok]) }
        case "jar":
            schemeRelay?.jarOn = input["on"] as? Bool ?? true
            done(["on": schemeRelay?.jarOn ?? false])
        case "cookies":
            ui.configuration.websiteDataStore.httpCookieStore.getAllCookies { cookies in
                done(["cookies": cookies.map { cookie -> [String: Any] in
                    ["name": cookie.name, "domain": cookie.domain, "path": cookie.path, "httpOnly": cookie.isHTTPOnly,
                     "secure": cookie.isSecure, "session": cookie.isSessionOnly,
                     "sameSite": cookie.sameSitePolicy?.rawValue ?? "", "valueLength": cookie.value.count]
                }])
            }
        case "benchEval":
            benchEval(size: input["size"] as? Int ?? 1 << 20, piece: input["piece"] as? Int ?? 1 << 20,
                      how: input["how"] as? String ?? "callAsync", done)
        case "pingEval":
            pingEval(count: input["n"] as? Int ?? 200, done)
        default:
            done(["error": "no such command: \(cmd)"])
        }
    }

    /// The app calling into the core page: `size` bytes in base64 pieces, one call after another.
    private func benchEval(size: Int, piece: Int, how: String, _ done: @escaping ([String: Any]) -> Void) {
        guard let core else { return done(["error": "no core page"]) }
        var chunk = Data(capacity: piece)
        while chunk.count < piece { chunk.append(CoreScheme.patternMiB.prefix(piece - chunk.count)) }
        let text = chunk.base64EncodedString()
        let started = Self.now()
        var sent = 0
        var times: [Double] = []
        let footprintBefore = Self.footprintMiB()
        var footprintMax = footprintBefore
        func next() {
            guard sent < size else {
                return done(["ms": Self.now() - started, "calls": times.count, "medianCallMs": Self.median(times),
                             "footprintBeforeMiB": footprintBefore, "footprintMaxMiB": footprintMax])
            }
            let callStart = Self.now()
            let finish = { (error: Error?) in
                if let error { return done(["error": "\(error)", "sent": sent]) }
                times.append(Self.now() - callStart)
                sent += piece
                if times.count % 16 == 0 { footprintMax = max(footprintMax, Self.footprintMiB()) }
                next()
            }
            if how == "evaluate" {
                core.evaluateJavaScript("window.bench.take('\(text)')") { _, error in finish(error) }
            } else {
                core.callAsyncJavaScript("return window.bench.take(data)", arguments: ["data": text], in: nil,
                                         in: .page) { result in
                    if case let .failure(error) = result { finish(error) } else { finish(nil) }
                }
            }
        }
        next()
    }

    private func pingEval(count: Int, _ done: @escaping ([String: Any]) -> Void) {
        guard let core else { return done(["error": "no core page"]) }
        var times: [Double] = []
        func next() {
            guard times.count < count else {
                return done(["median": Self.median(times), "p95": Self.percentile(times, 0.95)])
            }
            let start = Self.now()
            core.callAsyncJavaScript("return 1", arguments: [:], in: nil, in: .page) { _ in
                times.append(Self.now() - start)
                next()
            }
        }
        next()
    }

    static func median(_ list: [Double]) -> Double { percentile(list, 0.5) }

    static func percentile(_ list: [Double], _ p: Double) -> Double {
        guard !list.isEmpty else { return -1 }
        let sorted = list.sorted()
        let value = sorted[min(sorted.count - 1, Int(Double(sorted.count - 1) * p))]
        return (value * 100).rounded() / 100
    }
}
#endif
