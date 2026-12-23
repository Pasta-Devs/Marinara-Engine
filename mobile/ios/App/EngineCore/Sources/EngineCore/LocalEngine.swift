#if DEBUG
import Foundation
import Security
import WebKit

/// The Engine on this phone (#11270): the core's page (CorePage), the relay to it (CoreRelay) and what the interface's
/// web view needs to show the client on it (InterfaceScheme). This is the only place that makes them, and only a debug
/// build has it: mobile/scripts/check-ios-release.sh fails when a release build holds this file's text or the core's and
/// the interface's files. The piece that lets a person choose this phone takes the #if away.
///
///   let engine = LocalEngine(files: .init(core: ..., interface: ..., cookies: ...), plugins: [...], note: ...)
///   put engine.coreView in the window, under the interface, and leave it there
///   engine.start()
///   show `engine` in a view that takes an InterfaceHost
///   engine.flush { ... } when the app leaves the foreground
@available(iOS 17.4, macOS 14.4, *)
@MainActor
public final class LocalEngine: InterfaceHost {
    /// Where the app keeps what the Engine is made of.
    public struct Files {
        let core: URL
        let interface: URL
        let cookies: URL

        /// `core` is the core's page with its bundle, `interface` the client with its headers, and `cookies` the file for
        /// the interface's cookies.
        public init(core: URL, interface: URL, cookies: URL) {
            (self.core, self.interface, self.cookies) = (core, interface, cookies)
        }
    }

    /// Why the Engine cannot go on: its page's process ended for the third time in two minutes, or the app could not
    /// keep the interface's frames from the core.
    public var onStopped: ((String) -> Void)?
    public var saves: InterfaceSaves? {
        get { scheme.saves }
        set { scheme.saves = newValue }
    }

    let page: CorePage
    let relay = CoreRelay()
    let scheme: InterfaceScheme
    /// mobile/core/ios-interface.js.
    private let script: String?
    private let note: (String) -> Void
    private var ends: [Date] = []
    private var starts = 0
    private var stopped = false
    /// The rule that keeps frames from the core, once it is ready, and the load that waits for it.
    private var rule: WKContentRuleList?
    private var waiting: (() -> Void)?

    /// Nil when the app does not hold the interface. `plugins` are the core page's own: the files and the HTTP.
    public init?(files: Files, plugins: [CorePlugin], note: @escaping (String) -> Void) {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard let interface = InterfaceFiles(folder: files.interface),
              SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess
        else { return nil }
        self.note = note
        page = CorePage(folder: files.core, plugins: plugins + [relay], note: note)
        scheme = InterfaceScheme(
            key: bytes.map { String(format: "%02x", $0) }.joined(), files: interface, relay: relay,
            cookies: CookieJar(file: files.cookies), note: note)
        script = try? String(contentsOf: files.core.appendingPathComponent("ios-interface.js"), encoding: .utf8)
        page.onEnded = { [weak self] in self?.restart("its process ended") }
        relay.onBroken = { [weak self] in self?.linkBroke() }
    }

    // MARK: The core

    /// The core's web view, for the app to keep in its window.
    public var coreView: WKWebView { page.webView }
    /// The core's state (starting, ready or failed) and why it failed.
    public var state: (name: String, reason: String?) { (relay.state, relay.reason) }

    public func start() {
        note("The Engine on this phone starts")
        starts += 1
        page.load()
    }

    /// Writes every pending save, and says what the storage refused, or nil.
    public func flush(_ done: @escaping (String?) -> Void) {
        relay.flush(done)
    }

    /// The person leaves this phone's Engine: its saves are written, and then its page goes.
    public func close() {
        guard !stopped else { return }
        stopped = true
        scheme.close()
        relay.flush { [self] error in
            if let error { note("The core's last save: \(error)") }
            relay.close("The Engine on this phone was closed")
            page.unload()
        }
    }

    /// The core's page is gone: what was in flight fails, and the page loads again and says hello, after which the
    /// interface's next request is answered. The third time in two minutes it stays down.
    private func restart(_ why: String) {
        guard !stopped else { return }
        relay.pageLeft("The Engine's core stopped and starts again")
        let now = Date()
        ends = ends.filter { now.timeIntervalSince($0) < 120 } + [now]
        note("The core's page starts again: \(why) (\(ends.count) in two minutes)")
        guard ends.count < 3 else { return stop("crashed") }
        start()
    }

    /// The page let its link go. When its process ended, CorePage says so at the same moment, and that restart counts.
    private func linkBroke() {
        let start = starts
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
            if let self, starts == start { restart("its link to the app broke") }
        }
    }

    private func stop(_ why: String) {
        stopped = true
        relay.close("The Engine's core on this phone stopped")
        page.unload()
        onStopped?(why)
    }

    // MARK: The interface

    public var origin: String { InterfaceScheme.origin }

    public func attach(to configuration: WKWebViewConfiguration) {
        configuration.setURLSchemeHandler(scheme, forURLScheme: InterfaceScheme.name)
        let scripts = configuration.userContentController
        for source in ["window.\(InterfaceScheme.keyName) = '\(scheme.key)'", script ?? ""] {
            scripts.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        // Made anew each time: a rule kept from another version of the app would be another rule.
        WKContentRuleListStore.default().compileContentRuleList(
            forIdentifier: "interface", encodedContentRuleList: InterfaceScheme.rule
        ) { [weak self] rule, error in
            guard let self else { return }
            guard let rule else {
                note("The rule for the interface's frames was refused: \(error?.localizedDescription ?? "")")
                return stop("load_failed")
            }
            self.rule = rule
            if !leavesRuleOut { scripts.add(rule) }
            ready()
        }
    }

    public func whenGuarded(_ load: @escaping () -> Void) {
        waiting = load
        if rule != nil { ready() }
    }

    private func ready() {
        waiting?()
        waiting = nil
    }

    public func decide(_ action: WKNavigationAction, byApp: Bool) -> WKNavigationActionPolicy? {
        guard let url = action.request.url, url.scheme?.lowercased() == InterfaceScheme.name else { return nil }
        // It can be nil, though Swift does not say so, for a load of the app's own (EngineViewController).
        let source = action.value(forKey: "sourceFrame") as? WKFrameInfo
        let origin = source?.securityOrigin
        let fromInterface = source?.isMainFrame == true && origin?.protocol == InterfaceScheme.name && origin?.host == InterfaceScheme.host
        let own = fromInterface || (byApp && action.targetFrame?.isMainFrame == true && source?.isMainFrame != false)
        guard own, action.request.httpMethod == "GET" else {
            note("Refused a navigation to the interface that a frame asked for")
            return .cancel
        }
        if action.shouldPerformDownload {
            scheme.save(url)
            return .cancel
        }
        if action.targetFrame?.isMainFrame == true { scheme.going = url }
        return .allow
    }

    /// For the checks: leaves the rule out, so that only the key and decide() stand between a frame and the core. Set it
    /// before attach().
    var leavesRuleOut = false
}
#endif
