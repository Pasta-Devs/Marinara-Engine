import Foundation
import Security
import WebKit

/// Where the app keeps what the Engine on this phone is made of. A phone too old to run it knows this too.
public struct EngineFiles {
    /// The oldest iOS that runs the core: FLOOR in mobile/core/strings.mjs.
    public static let systemFloor = "17.4"

    let core: URL
    let interface: URL
    let cookies: URL

    /// `core` is the core's page with its bundle, `interface` the client with its headers, and `cookies` the file for the
    /// interface's cookies.
    public init(core: URL, interface: URL, cookies: URL) {
        (self.core, self.interface, self.cookies) = (core, interface, cookies)
    }

    /// The app's own, or nil for an app that was built without the Engine.
    public static var app: EngineFiles? {
        guard let core = Bundle.main.url(forResource: "core", withExtension: nil),
              let interface = Bundle.main.url(forResource: "interface", withExtension: nil)
        else { return nil }
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return EngineFiles(core: core, interface: interface, cookies: support.appendingPathComponent("interface-cookies.plist"))
    }
}

/// The Engine on this phone (#11270): the core's page (CorePage), the relay to it (CoreRelay) and what the interface's
/// web view needs to show the client on it (InterfaceScheme). This is the only place that makes them. In a release build
/// only MainViewController.startOnPhone makes one of these, for the connect screen's HostPlugin.startOnPhone; a debug
/// build's InterfaceDriver is the other way.
///
///   if #available(iOS 17.4, *), let files = EngineFiles.app     the core can run on this phone, in this app
///   let engine = LocalEngine(files: files, plugins: LocalEngine.appPlugins, note: ...)
///   put engine.coreView in the window, under the interface, and leave it there
///   engine.start(), and engine.onState hears "ready"
///   show `engine` in a view that takes an InterfaceHost; another one may follow when that is gone
///   engine.flush { ... } when the app leaves the foreground, and stays with it while engine.sinceWork is small
@available(iOS 17.4, macOS 14.4, *)
@MainActor
public final class LocalEngine: InterfaceHost {
    /// The core is ready, or says why it cannot start or go on ("failed", with the reason).
    public var onState: ((_ state: String, _ reason: String?) -> Void)?
    /// Why the Engine cannot go on: its page's process ended for the third time in two minutes, or the app could not
    /// keep the interface's frames from the core.
    public var onStopped: ((String) -> Void)?
    public var saves: InterfaceSaves? {
        get { scheme.saves }
        set { scheme.saves = newValue }
    }

    public let youTube: YouTubePlayer
    let page: CorePage
    let relay = CoreRelay()
    private(set) var scheme: InterfaceScheme
    /// mobile/core/ios-interface.js.
    private let script: String
    private let note: (String) -> Void
    private let plugins: [CorePlugin]
    private var ends: [Date] = []
    private var starts = 0
    /// How often the core's page went and started again: what was asked of the one before has failed.
    public private(set) var restarts = 0
    private var stopped = false
    /// The rule that keeps frames from the core, once it is ready, and the load that waits for it.
    private var rule: WKContentRuleList?
    private var waiting: (() -> Void)?
    /// How many web views have gone: a rule that was still being compiled for one of them is not the next one's.
    private var detached = 0
    /// Whether the rule is in place for the web view that shows the interface, and who hears when it is.
    public var isGuarded: Bool { rule != nil }
    public var onGuarded: (() -> Void)?

    #if os(iOS)
    /// The app's own plugins for the core: its files, its HTTP and the encryption of saved API keys.
    public static let appPlugins: [CorePlugin] = [DeviceFilesPlugin.app, HostHttpPlugin.app, SecretsPlugin.app]
    #endif

    /// Nil when the folders do not hold the Engine. `plugins` are the core page's own: the files, the HTTP and the secrets.
    public init?(files: EngineFiles, plugins: [CorePlugin], note: @escaping (String) -> Void) {
        guard let interface = InterfaceFiles(folder: files.interface),
              let script = try? String(contentsOf: files.core.appendingPathComponent("ios-interface.js"), encoding: .utf8),
              let key = Self.newKey()
        else { return nil }
        (self.note, self.script, self.plugins) = (note, script, plugins + [relay])
        page = CorePage(folder: files.core, plugins: self.plugins, note: note)
        youTube = YouTubePlayer(note: note)
        scheme = InterfaceScheme(
            key: key, files: interface, relay: relay, cookies: CookieJar(file: files.cookies), youTube: youTube, note: note)
        page.onEnded = { [weak self] in self?.restart("its process ended") }
        relay.onBroken = { [weak self] in self?.linkBroke() }
        relay.onState = { [weak self] in
            if let self, !stopped { onState?(relay.state, relay.reason) }
        }
    }

    /// 32 random bytes, as text.
    private static func newKey() -> String? {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { return nil }
        return bytes.map { String(format: "%02x", $0) }.joined()
    }

    // MARK: The core

    /// The core's web view, for the app to keep in its window.
    public var coreView: WKWebView { page.webView }
    /// The core's state (starting, ready or failed) and why it failed.
    public var state: (name: String, reason: String?) { (relay.state, relay.reason) }

    /// How many Engines still write their last changes, and what starts the one after them: two cores never share the
    /// files.
    private static var closing = 0
    private static var next: (() -> Void)?
    /// Ends this one, with why its last save did not finish, or nil; set while it closes.
    private var leave: ((String?) -> Void)?
    /// How long a page that was asked to close may say nothing, in seconds.
    private static let silence = 5.0
    /// The seconds that a page which answers gets on top: what a computer gives a core's own closing steps, waiting for open
    /// answers included (SHUTDOWN_FORCE_EXIT_DEADLINE_MS in packages/server/src/lib/shutdown-steps.ts).
    private static let closingSteps = 8.0

    public func start() {
        guard !stopped else { return }
        guard Self.closing == 0 else {
            Self.next = { [weak self] in self?.start() }
            return
        }
        note("The Engine on this phone starts")
        starts += 1
        page.load()
    }

    /// The seconds since the core last had something in hand that breaks off when iOS stops the app: a request of its own to
    /// a provider or another site, or one of the interface's that can change something. 0 while it has.
    public var sinceWork: TimeInterval {
        max(0, -(plugins.map(\.workedAt).max() ?? .distantPast).timeIntervalSinceNow)
    }

    /// Writes every pending save, and says what the storage refused, or nil.
    public func flush(_ done: @escaping (String?) -> Void) {
        relay.flush(done)
    }

    /// The person leaves this phone's Engine: its saves are written, the core closes, and then its page goes and `done` is
    /// called. A page that does not answer goes after `silence`, and one that does after `closingSteps` more at the latest.
    /// Only this phone's next Engine waits for that (`next`).
    public func close(_ done: @escaping () -> Void = {}) {
        scheme.close()
        guard !stopped else { return done() }
        stopped = true
        Self.closing += 1
        let asked = Date()
        let after = { String(format: "after %.1f s", -asked.timeIntervalSinceNow) }
        var answered = false
        var reached = relay.state == "ready" ? "its page did not answer" : "its core was not ready"
        relay.onClosing = { saved in
            answered = true
            reached = saved
                ? "its page wrote the first save \(after()) and did not finish closing"
                : "its page answered \(after()) and did not write the first save"
        }
        leave = { [self] why in
            leave = nil
            if let why { note("The core's last save: \(why) \(after()): \(reached)") }
            relay.close("The Engine on this phone was closed")
            page.unload()
            done()
            Self.closing -= 1
            guard Self.closing == 0, let next = Self.next else { return }
            Self.next = nil
            next()
        }
        relay.flush(closing: true) { [self] error in leave?(error.map { "failed (\($0))" }) }
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.silence) { [weak self] in
            if !answered { self?.leave?("given up") }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.silence + Self.closingSteps) { [weak self] in
            self?.leave?("given up")
        }
    }

    /// The core's page is gone: what was in flight fails, and the page loads again and says hello, after which the
    /// interface's next request is answered. The third time in two minutes it stays down.
    private func restart(_ why: String) {
        guard !stopped else {
            // Gone while it closed: it writes nothing more, so nothing waits for it.
            leave?(why)
            return
        }
        relay.pageLeft("The Engine's core stopped and starts again")
        let now = Date()
        ends = ends.filter { now.timeIntervalSince($0) < 120 } + [now]
        note("The core's page starts again: \(why) (\(ends.count) in two minutes)")
        guard ends.count < 3 else { return stop("crashed") }
        restarts += 1
        start()
    }

    /// The page let its link go. When its process ended, CorePage says so at the same moment, and that restart counts. A
    /// page that closes keeps its time, since it can write to the files without the link.
    private func linkBroke() {
        let start = starts
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
            if let self, !stopped, starts == start { restart("its link to the app broke") }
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
        let detached = detached
        configuration.setURLSchemeHandler(scheme, forURLScheme: InterfaceScheme.name)
        // Its script asks for the next reply of a chapter.
        CorePage.runOn(configuration)
        let scripts = configuration.userContentController
        for source in ["window.\(InterfaceScheme.keyName) = '\(scheme.key)'", script] {
            scripts.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        #if DEBUG
        if check.leavesPolicyOut { scheme.files.common["Content-Security-Policy"] = nil }
        youTube.standIn = check.youTube
        scripts.addUserScript(WKUserScript(source: check.script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif
        let compiled = { [weak self] (rule: WKContentRuleList?, error: Error?) in
            guard let self, self.detached == detached else { return }
            guard let rule else {
                note("The rule for the interface's frames was refused: \(error?.localizedDescription ?? "")")
                return stop("load_failed")
            }
            self.rule = rule
            #if DEBUG
            if !check.leavesRuleOut { scripts.add(rule) }
            #else
            scripts.add(rule)
            #endif
            ready()
        }
        #if DEBUG
        if Self.refusesRule {
            Self.refusesRule = false
            return DispatchQueue.main.asyncAfter(deadline: .now() + 1) { compiled(nil, nil) }
        }
        #endif
        // Made anew each time: a rule kept from another version of the app would be another rule.
        WKContentRuleListStore.default().compileContentRuleList(
            forIdentifier: "interface", encodedContentRuleList: InterfaceScheme.rule, completionHandler: compiled)
    }

    public func whenGuarded(_ load: @escaping () -> Void) {
        waiting = load
        if rule != nil { ready() }
    }

    private func ready() {
        waiting?()
        waiting = nil
        onGuarded?()
    }

    public func detach() {
        scheme.close()
        (rule, waiting) = (nil, nil)
        detached += 1
        // The next view's key is its own.
        if let key = Self.newKey() { scheme = scheme.renewed(key: key) }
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

    #if DEBUG
    /// What a check changes, before attach().
    struct Check {
        /// Leaves the rule out, so that only the key and decide() stand between a frame and the core.
        var leavesRuleOut = false
        /// Leaves the client's content security policy out, which lets no other site's frame load.
        var leavesPolicyOut = false
        /// Runs in the interface's main frame before its own scripts.
        var script = ""
        /// Runs in the place of YouTube's script.
        var youTube: String?
    }
    var check = Check()

    /// For a check: the next web view's rule is refused, a second after WebKit is asked for it.
    static var refusesRule = false
    #endif
}
