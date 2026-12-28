import Foundation
import Security
import WebKit

/// The page the Engine's core runs in: mobile/core/index.html at marinara-core://app, in a web view of its own. The
/// interface's web views share nothing with it: not the scheme, not a process, not cookies or storage (its store lives in
/// memory only, since the core keeps its data in the app's files).
///
/// The app puts `webView` in its window under the interface and leaves it there while the core runs: out of the window
/// WebKit freezes the page's timers. The page may be loaded by load() alone. It can go nowhere else, reload itself or
/// open a frame, so what runs in it is the app's own files.
///
/// iOS 17.4 is the oldest system the core runs on. On an older one the app stays a client of an Engine elsewhere.
@available(iOS 17.4, macOS 14.4, *)
@MainActor
public final class CorePage: NSObject, WKNavigationDelegate {
    static let address = URL(string: "\(CoreScheme.name)://\(CoreScheme.host)/index.html")!
    /// Where the page's main frame finds the key, and its first script takes it (mobile/core/ios-app.mjs).
    private static let keyName = "marinaraCoreKey"
    /// Where it finds the secret this iPhone marks its downloaded packages with (PackageKey.swift).
    private static let packageKeyName = "marinaraPackageKey"
    /// Where it finds the key with which the core's worker calls the app's encryption (SecretsPlugin.swift).
    private static let workerKeyName = "marinaraSecretsKey"

    public let webView: WKWebView
    private let scheme: CoreScheme
    private let plugins: [CorePlugin]
    private let note: (String) -> Void
    /// The load the app asked for, until it commits or fails.
    private var ownLoad: WKNavigation?
    /// iOS ended the page's process, as it does when memory runs short. A write it had sent is still done. Without this,
    /// the page loads again.
    var onEnded: (() -> Void)?

    /// `folder` holds index.html and what it loads. `note` writes a line to the app's log, on the main thread.
    public init(folder: URL, plugins: [CorePlugin], note: @escaping (String) -> Void) {
        (self.note, self.plugins) = (note, plugins)
        scheme = CoreScheme(folder: folder, plugins: plugins, note: note)
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        Self.runOn(configuration)
        configuration.setURLSchemeHandler(scheme, forURLScheme: CoreScheme.name)
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        webView.navigationDelegate = self
        #if DEBUG
        webView.isInspectable = true
        #endif
    }

    /// Loads the page, or loads it again, with a new key: what a page before it still asks for is refused.
    public func load() {
        var bytes = [UInt8](repeating: 0, count: 64)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else {
            return note("The core's page did not load: no random bytes for its key")
        }
        let (key, workerKey) = (Data(bytes.prefix(32)).hex, Data(bytes.suffix(32)).hex)
        (scheme.key, scheme.workerKey) = (key, workerKey)
        plugins.forEach { $0.pageLoads(note: note) }
        let scripts = webView.configuration.userContentController
        scripts.removeAllUserScripts()
        scripts.addUserScript(WKUserScript(
            source: "window.\(Self.keyName) = '\(key)'; window.\(Self.packageKeyName) = '\(PackageKey.read(note: note))'; "
                + "window.\(Self.workerKeyName) = '\(workerKey)'",
            injectionTime: .atDocumentStart, forMainFrameOnly: true))
        ownLoad = webView.load(URLRequest(url: Self.address))
    }

    // MARK: Where the page may go

    /// Nowhere but where load() sends it. This also refuses every frame that would load something, a reload the page
    /// asks for, links, forms and downloads.
    public func webView(
        _ webView: WKWebView,
        decidePolicyFor action: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        let own = ownLoad != nil && action.targetFrame?.isMainFrame == true && action.request.url == Self.address
        if !own { note("Refused a navigation in the core's page") }
        decisionHandler(own ? .allow : .cancel)
    }

    public func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        if navigation === ownLoad { ownLoad = nil }
    }

    public func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard navigation === ownLoad else { return }
        ownLoad = nil
        note("The core's page did not load: \((error as NSError).domain) \((error as NSError).code)")
    }

    public func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        note("The core page's process ended")
        if let onEnded { onEnded() } else { load() }
    }

    /// Lets a page with this configuration run as long as the app does. Otherwise WebKit has iOS stop its process two seconds
    /// after the app left the screen, whatever time the app was given, and with it the reply the core waits for
    /// (BackgroundWork in the app). Once the app stops, its pages stop too. WebKit reads this only when it makes the web
    /// view.
    static func runOn(_ configuration: WKWebViewConfiguration) {
        configuration.preferences.inactiveSchedulingPolicy = .none
    }

    /// Ends the page for good: nothing it still asks for is answered.
    func unload() {
        (scheme.key, scheme.workerKey) = (nil, nil)
        onEnded = nil
        webView.stopLoading()
        webView.removeFromSuperview()
    }
}
