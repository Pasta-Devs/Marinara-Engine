import AVFoundation
import EngineCore
import UIKit
import WebKit

/// The Engine's page, in a web view of its own. Capacitor is not in it, and the page finds no script message handler: it is
/// remote content of any version, and a mistyped address can open someone else's site. What the page needs from the app
/// goes through WebKit's own delegates, which the app answers by its rules: where pages may go, downloads, sign-in, the
/// microphone and the status bar's colors. Its one way to reach the app itself is the script for the notification that a
/// reply is ready and for the app's icon (ReplyNotifications). The interface of the Engine on this phone (`phone`,
/// #11270) shows here too, by the same rules: its pages and its answers come from the app instead of an address, with a
/// script of the app's before the page's own, and it reaches nothing else of the app but YouTube's player. A sign-in on
/// another site, which a proxy in front of the Engine redirects to, shows here as well (startSigningIn), below a bar of
/// the app's own, and gets less than the Engine's page.
final class EngineViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    typealias Answer = (URLSession.AuthChallengeDisposition, URLCredential?) -> Void

    /// The address of the page's link that shows the connect screen, as Change server does (Settings > Advanced in the
    /// Engine's client). iOS does not know its scheme: the web view asks the app about the link, and opens no such one.
    private static let changeEngine = "marinara-engine-app:change"

    let origin: String
    let webView: WKWebView
    /// The Engine on this phone, or nil for one at an address.
    private let phone: InterfaceHost?
    private weak var main: MainViewController?
    private lazy var files = SavedFiles(engine: self)
    private let notifications: ReplyNotifications
    private var observations: [NSKeyValueObservation] = []
    private var lightPage = false
    private var crashes: [Date] = []
    /// Whether the Engine's main frame or the app started the main frame's latest navigation, so that its answer may
    /// become a download. A frame can navigate the main frame too (a link with target=_top), and a file it gets that
    /// way is refused like any other download a frame offers.
    private var mainFrameNavigationByEngine = true
    /// The app's own load of the main frame (load, reload, or the Engine's window.open), from the call until it
    /// commits or fails, redirects included. Only while one is pending does a navigation without a source frame count
    /// as the app's.
    private var ownLoad: WKNavigation?
    private weak var engineRequest: WKNavigation?
    private var engineRequestURL: String?
    private weak var replacedRedirect: WKNavigation?
    /// The app's bar while the web view signs in to the Engine on another site (startSigningIn), or nil.
    private var signInBar: SignInBar?
    var signingIn: Bool { signInBar != nil }
    /// How many pages lie before that sign-in's first one in the web view's history, or nil until it is there.
    private var pagesBeforeSignIn: Int?
    /// The web view's place on the screen, which it fills. While a page fills the screen, WebKit takes the web view out of
    /// here, and afterwards it brings back the frame and the autoresizing mask but no constraints. So those are on this.
    private let holder = UIView()
    /// Where the web view starts: at the top of the screen, or below the bar.
    private var top: NSLayoutConstraint?
    /// HTTP sign-in challenges waiting for the dialog, the one it shows first.
    private var signIns: [(challenge: URLAuthenticationChallenge, answer: Answer)] = []
    private var signInShowing = false
    /// Answers the page's open alert, confirm or prompt as cancelled.
    private var closePanel: (() -> Void)?
    private(set) var closed = false
    /// Who waits for the page to have left (leave).
    private var whenLeft: (() -> Void)?
    /// Whether the Engine is the one on this phone.
    var isOnThisPhone: Bool { phone != nil }

    convenience init(phone: InterfaceHost, main: MainViewController) {
        self.init(origin: phone.origin, phone: phone, main: main)
    }

    init(origin: String, phone: InterfaceHost? = nil, main: MainViewController) {
        self.origin = origin
        self.phone = phone
        self.main = main
        let configuration = WKWebViewConfiguration()
        // Cookies and storage persist across launches, so the Engine's login does too.
        configuration.websiteDataStore = .default()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.preferences.isElementFullscreenEnabled = true
        // With this on, WebKit asks a service of the system whether the address of each page load, and of each redirect on
        // its way, is a fraudulent site. A page waits only a moment for the answers. A download waits for the last one
        // without a limit, and WebKit does not tell the app: on a simulator just started, a file did not come within a
        // minute. The user gave the Engine's address, so only a sign-in's pages on other sites turn it on (didCommit).
        configuration.preferences.isFraudulentWebsiteWarningEnabled = false
        // By this name, without a version, the Engine's client knows that it is in the app, as on Android
        // (capacitor.config.json). What is there is WebKit's own "Mobile/15E148".
        configuration.applicationNameForUserAgent = [configuration.applicationNameForUserAgent, "MarinaraEngineApp"]
            .compactMap { $0 }.joined(separator: " ")
        phone?.attach(to: configuration)
        notifications = ReplyNotifications(controller: configuration.userContentController)
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init(nibName: nil, bundle: nil)
        notifications.engine = self
        NotificationCenter.default.addObserver(
            self, selector: #selector(windowShowed(_:)), name: UIWindow.didBecomeVisibleNotification, object: nil)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func loadView() {
        // Not opaque until the first page has drawn, so the app's dark background shows instead of a white flash.
        webView.isOpaque = false
        webView.backgroundColor = .appBackground
        // WebKit sets the scroll view's insets by the page's viewport-fit: a page with viewport-fit=cover, as the
        // Engine's client has, draws under the bars and the screen's edges and keeps clear of them with
        // env(safe-area-inset-*), and any other page is kept within the safe area. So the app leaves
        // contentInsetAdjustmentBehavior and the scroll view's background to WebKit.
        webView.scrollView.bounces = false
        // The Engine has drawers and swipes of its own: no edge swipe through the history, no link previews.
        webView.allowsBackForwardNavigationGestures = false
        webView.allowsLinkPreview = false
        webView.navigationDelegate = self
        webView.uiDelegate = self
        #if DEBUG
        // Safari's Web Inspector can open the page of a debug build, as Chrome's DevTools can on Android.
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        #endif
        // On an iPad the page starts below the status bar, on the page's own color: the Engine's wide layout puts its
        // toolbar at the very top without the safe area, where the clock and the window's controls would cover it.
        let screen = UIView()
        screen.backgroundColor = .appBackground
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        holder.addSubview(webView)
        holder.translatesAutoresizingMaskIntoConstraints = false
        screen.addSubview(holder)
        startWebView(at: UIDevice.current.userInterfaceIdiom == .pad ? screen.safeAreaLayoutGuide.topAnchor : screen.topAnchor)
        NSLayoutConstraint.activate([
            holder.leadingAnchor.constraint(equalTo: screen.leadingAnchor),
            holder.trailingAnchor.constraint(equalTo: screen.trailingAnchor),
            holder.bottomAnchor.constraint(equalTo: screen.bottomAnchor),
        ])
        view = screen
        observations = [
            webView.observe(\.themeColor) { [weak self] _, _ in self?.followPageColors() },
            webView.observe(\.underPageBackgroundColor) { [weak self] _, _ in self?.followPageColors() },
        ]
    }

    private func startWebView(at edge: NSLayoutYAxisAnchor) {
        top?.isActive = false
        top = holder.topAnchor.constraint(equalTo: edge)
        top?.isActive = true
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        phone?.saves = files
        phone?.youTube.opens = { UIApplication.shared.open($0) }
        notifications.open()
        load()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        phone?.youTube.fit()
    }

    /// Loads the Engine's first page, or loads it anew.
    func load() {
        guard let url = URL(string: origin + "/") else { return }
        guard let phone else {
            ownLoad = webView.load(URLRequest(url: url))
            return
        }
        phone.whenGuarded { [weak self] in
            if let self, !closed { ownLoad = webView.load(URLRequest(url: url)) }
        }
    }

    /// The page leaves, as when a browser goes to another one, and saves what it has not yet: a draft, a setting. The
    /// page of a web view that is only taken away hears nothing. `done` once it has left, or when it takes longer than
    /// a second. Then the app closes the view.
    func leave(_ done: @escaping () -> Void) {
        stop()
        whenLeft = done
        webView.load(URLRequest(url: URL(string: "about:blank")!))
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in self?.left() }
    }

    private func left() {
        let done = whenLeft
        whenLeft = nil
        done?()
    }

    /// Before the app takes the web view away.
    func close() {
        stop()
        webView.stopLoading()
        notifications.close()
        phone?.detach()
    }

    /// Answers what waits and stops downloads.
    private func stop() {
        closed = true
        observations = []
        phone?.youTube.leave()
        files.close()
        let waiting = signIns
        signIns = []
        waiting.forEach { $0.answer(.cancelAuthenticationChallenge, nil) }
        closePanel?()
        presentedViewController?.dismiss(animated: false)
    }

    func topmost() -> UIViewController {
        var top: UIViewController = self
        while let presented = top.presentedViewController { top = presented }
        return top
    }

    // MARK: The status bar

    override var preferredStatusBarStyle: UIStatusBarStyle {
        signingIn ? .default : lightPage ? .darkContent : .lightContent
    }

    /// The status bar's text follows the page: dark on a light page, light on a dark one. The page's theme-color says
    /// which, else its background. Over a sign-in it lies on the app's own bar, which follows the phone's scheme.
    private func followPageColors() {
        guard !signingIn, let color = webView.themeColor ?? webView.underPageBackgroundColor else { return }
        var red: CGFloat = 0, green: CGFloat = 0, blue: CGFloat = 0, alpha: CGFloat = 0
        guard color.resolvedColor(with: traitCollection).getRed(&red, green: &green, blue: &blue, alpha: &alpha),
              alpha > 0
        else { return }
        view.backgroundColor = color
        let light = 0.299 * red + 0.587 * green + 0.114 * blue > 0.5
        guard light != lightPage else { return }
        lightPage = light
        Trace.note("The Engine page is \(light ? "light" : "dark")")
        main?.setNeedsStatusBarAppearanceUpdate()
    }

    // MARK: Where pages may go

    func webView(
        _ webView: WKWebView,
        decidePolicyFor action: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if url.scheme?.lowercased() == "marinara-engine-app" {
            decisionHandler(.cancel)
            // A link of the Engine's own page. A frame that leads the main frame there is not that page.
            guard url.absoluteString == Self.changeEngine, action.navigationType == .linkActivated,
                  action.targetFrame?.isMainFrame == true, Self.source(of: action) != nil, startedByEngine(action), !closed
            else { return Trace.note("Refused to show the connect screen") }
            main?.showConnectScreen(reason: nil)
            return
        }
        if let policy = phone?.decide(action, byApp: ownLoad != nil) { return decisionHandler(policy) }
        if action.shouldPerformDownload {
            return decisionHandler(mayDownload(url, offeredBy: Self.source(of: action)) ? .download : .cancel)
        }
        let inFrame = action.targetFrame.map { !$0.isMainFrame } ?? false
        if signingIn, !inFrame {
            // The connect screen shows already: the page that leaves goes nowhere else.
            if closed { return decisionHandler(url.absoluteString == "about:blank" ? .allow : .cancel) }
            // The Engine's page is still there, and leads elsewhere before a page of the sign-in came.
            if showsEngine, !isRedirect(to: url) { stopSigningIn() }
        }
        switch url.scheme?.lowercased() ?? "" {
        case "http", "https":
            // Frames load in place. The page stays on the Engine's origin, and any other site opens in Safari.
            if inFrame { return decisionHandler(.allow) }
            if Address.sameOrigin(url, origin) {
                if action.targetFrame?.isMainFrame == true {
                    mainFrameNavigationByEngine = startedByEngine(action)
                    if #available(iOS 27, *), let redirect = returningRequest(action, to: url) {
                        replacedRedirect = redirect
                        decisionHandler(.cancel)
                        #if DEBUG
                        Trace.note("Started the returning Engine request in a fresh navigation")
                        #endif
                        ownLoad = webView.load(action.request)
                        if ownLoad == nil { stopSigningIn() }
                        return
                    }
                }
                notifications.offer(true)
                return decisionHandler(.allow)
            }
            if !signingIn, !closed, phone == nil, isRedirect(to: url) { startSigningIn() }
            if signingIn {
                guard url.scheme?.lowercased() == "https" || origin.hasPrefix("http:") else {
                    decisionHandler(.cancel)
                    main?.showConnectScreen(reason: "sign_in_insecure")
                    return
                }
                if pagesBeforeSignIn == nil { nameSignIn(url) }
                notifications.offer(false)
                return decisionHandler(.allow)
            }
            // The pages of a sign-in that is over stay in the web view's history. Nothing leads back to them.
            if action.navigationType == .backForward { return decisionHandler(.cancel) }
            Trace.note("Opened another site outside the app")
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
        case "about", "blob", "data":
            // A frame's own content: about:blank, srcdoc, a blob or a data: address.
            decisionHandler(inFrame || url.absoluteString == "about:blank" ? .allow : .cancel)
        default:
            // mailto:, tel: and the like go to the app that handles them.
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
        }
    }

    /// The app opens no second window: a link to the Engine opens in place, and another site opens in Safari. A frame's
    /// new window on the Engine's origin is refused, because the app's own load of it may become a download. During a
    /// sign-in, which gets no download, every new window opens in place.
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for action: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = action.request.url,
           ["http", "https"].contains(url.scheme?.lowercased() ?? "") || (phone != nil && Address.sameOrigin(url, origin)) {
            if signingIn {
                webView.load(action.request)
            } else if !Address.sameOrigin(url, origin) {
                UIApplication.shared.open(url)
            } else if startedByEngine(action) {
                ownLoad = webView.load(action.request)
            } else {
                Trace.note("Refused a new window that a frame opened")
            }
        }
        return nil
    }

    /// The frame that started a navigation. It can be nil, though Swift does not say so: before iOS 18.5 WebKit leaves
    /// it out for a navigation to the address of a load the app asked for (webView.load or reload) that has not
    /// started yet.
    private static func source(of action: WKNavigationAction) -> WKFrameInfo? {
        action.value(forKey: "sourceFrame") as? WKFrameInfo
    }

    /// Whether the Engine's main frame started a navigation, or the app did. One without a source frame is the app's
    /// only while a load of the app's own is pending.
    private func startedByEngine(_ action: WKNavigationAction) -> Bool {
        guard let source = Self.source(of: action) else { return ownLoad != nil }
        return source.isMainFrame && Address.sameOrigin(source.securityOrigin, origin)
    }

    /// On iOS 27, when a cross-site redirect becomes a download, WebKit can close its provisional process
    /// before it hands the file to the app. If an automatic sign-in returns to the exact GET the Engine started,
    /// move that last request to a fresh navigation before it goes out. Never repeat a response or a login callback.
    @available(iOS 27, *)
    private func returningRequest(_ action: WKNavigationAction, to url: URL) -> WKNavigation? {
        let request = action.request
        guard !closed, phone == nil, showsEngine, pagesBeforeSignIn == nil,
              mainFrameNavigationByEngine, Self.source(of: action) != nil,
              let navigation = action.mainFrameNavigation, navigation !== ownLoad,
              action.navigationType == .other, request.httpMethod == "GET",
              request.httpBody == nil, request.httpBodyStream == nil,
              request.value(forHTTPHeaderField: "Authorization") == nil,
              request.value(forHTTPHeaderField: "Proxy-Authorization") == nil,
              url.user == nil, url.password == nil else { return nil }
        if !signingIn, !isRedirect(to: url) {
            engineRequest = navigation
            engineRequestURL = url.absoluteString
        }
        guard signingIn, isRedirect(to: url), navigation === engineRequest,
              engineRequestURL == url.absoluteString else { return nil }
        engineRequest = nil
        engineRequestURL = nil
        return navigation
    }

    // MARK: Signing in on another site

    /// The Engine's address answered a page load with a redirect to another site: a proxy in front of the Engine wants a
    /// sign-in there first. From here until a page on the Engine's origin has come (didCommit), the web view follows
    /// wherever the sign-in leads instead of handing it to Safari, whose cookies it does not share, and the app's own bar
    /// names the site on screen. Those pages get nothing of the app: what a page may do is bound to the Engine's origin,
    /// no script of the app's runs in them, and downloads, file fields and the full screen, which would cover the bar, are
    /// refused. Nothing but such a redirect gets here.
    private func startSigningIn() {
        Trace.note("The Engine's address leads to a sign-in on another site")
        let bar = SignInBar(
            cancel: { [weak self] in self?.main?.showConnectScreen(reason: nil) },
            back: { [weak self] in self?.webView.goBack() })
        signInBar = bar
        view.addSubview(bar)
        NSLayoutConstraint.activate([
            bar.topAnchor.constraint(equalTo: view.topAnchor),
            bar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])
        startWebView(at: bar.bottomAnchor)
        signInChanged()
    }

    /// The usual rules hold again: a page of the Engine is there.
    private func stopSigningIn() {
        guard let bar = signInBar else { return }
        Trace.note("The sign-in on another site is over")
        signInBar = nil
        pagesBeforeSignIn = nil
        startWebView(at: UIDevice.current.userInterfaceIdiom == .pad ? view.safeAreaLayoutGuide.topAnchor : view.topAnchor)
        bar.removeFromSuperview()
        signInChanged()
        followPageColors()
    }

    private func signInChanged() {
        webView.configuration.preferences.isElementFullscreenEnabled = !signingIn
        webView.configuration.preferences.isFraudulentWebsiteWarningEnabled = false
        // WebKit asks a delegate what it answers to once, when it is set (responds(to:)).
        webView.uiDelegate = nil
        webView.uiDelegate = self
        main?.setNeedsStatusBarAppearanceUpdate()
    }

    /// WebKit shows a page's video full screen in a window of its own, over the bar of a sign-in. It closes a video only
    /// once that is in there, so the app asks until the window is gone. The keyboard's windows have classes of their own.
    @objc private func windowShowed(_ note: Notification) {
        guard signingIn, let window = note.object as? UIWindow, type(of: window) == UIWindow.self, window != view.window
        else { return }
        Trace.note("Closed a video that covered a sign-in's bar")
        Task { [weak self, weak window] in
            while let self, let window, signingIn, !window.isHidden {
                webView.closeAllMediaPresentations(completionHandler: nil)
                try? await Task.sleep(nanoseconds: 100_000_000)
            }
        }
    }

    /// Whether the main frame's load has come to an address by a redirect of the server's. WebKit then gives the web
    /// view that address before it asks the app about it. For a link or a script it asks first, and the web view still has
    /// the address of the page they are on.
    private func isRedirect(to url: URL) -> Bool { webView.url?.absoluteString == url.absoluteString }

    /// Whether the page on screen, and not one that is still loading, is the Engine's.
    private var showsEngine: Bool { Address.sameOrigin(webView.backForwardList.currentItem?.url, origin) }

    /// Names a sign-in page's site in the bar.
    private func nameSignIn(_ page: URL?) {
        guard let host = page?.host, !host.isEmpty else { return }
        let before = webView.backForwardList.backList.count
        signInBar?.show(host, canGoBack: pagesBeforeSignIn.map { before > $0 } ?? false)
    }

    /// A file field of a sign-in page gets no file. iOS 18.4 and later ask the app, and only while it answers to this;
    /// otherwise the Engine's page would lose iOS's own picker. Earlier versions show that picker to every page.
    @available(iOS 18.4, *)
    func webView(
        _ webView: WKWebView,
        runOpenPanelWith parameters: WKOpenPanelParameters,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping ([URL]?) -> Void
    ) {
        Trace.note("Refused a file field during a sign-in")
        completionHandler(nil)
    }

    override func responds(to selector: Selector!) -> Bool {
        if #available(iOS 18.4, *),
           selector == #selector(webView(_:runOpenPanelWith:initiatedByFrame:completionHandler:)) { return signingIn }
        return super.responds(to: selector)
    }

    // MARK: Downloads

    /// A download goes to the save dialog only when the Engine's own main frame offers it, from an address the app
    /// saves from (savesFile). Any other is refused.
    private func mayDownload(_ url: URL, offeredBy frame: WKFrameInfo?) -> Bool {
        guard let frame, frame.isMainFrame, Address.sameOrigin(frame.securityOrigin, origin) else {
            Trace.note("Refused a download that a frame offered")
            return false
        }
        guard savesFile(from: url) else {
            Trace.note("Refused a download from another origin")
            return false
        }
        return true
    }

    /// Whether the app saves a file from an address: one on the Engine's origin, a blob of that origin or a data:
    /// address. It checks the address a download starts from, and SavedFiles the address its answer came from.
    func savesFile(from url: URL?) -> Bool {
        guard let url else { return false }
        switch url.scheme?.lowercased() {
        case "http", "https":
            return Address.sameOrigin(url, origin)
        case "blob":
            return Address.sameOrigin(URL(string: String(url.absoluteString.dropFirst("blob:".count))), origin)
        case "data":
            return true
        default:
            return false
        }
    }

    #if DEBUG
    /// For the UI test: a download of an address that only SavedFiles checks, as if the Engine's main frame offered it.
    func startDownload(_ url: URL) {
        webView.startDownload(using: URLRequest(url: url)) { [weak self] download in self?.files.track(download) }
    }
    #endif

    /// A page load that answers with a file, such as the Engine's backup link (which works for one request), becomes a
    /// download of that same answer, and the page stays where it was. Only a load of the main frame that the Engine's
    /// main frame or the app started counts.
    func webView(
        _ webView: WKWebView,
        decidePolicyFor response: WKNavigationResponse,
        decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void
    ) {
        let disposition = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition")
        let attachment = disposition?.lowercased().hasPrefix("attachment") ?? false
        guard attachment || !response.canShowMIMEType else { return decisionHandler(.allow) }
        if signingIn, response.isForMainFrame {
            if showsEngine {
                // A redirect from the Engine's page led to a file, and that page stays.
                stopSigningIn()
            } else {
                Trace.note("Refused a download during a sign-in")
                decisionHandler(.cancel)
                // The sign-in is done and led back to a file, which no page of the Engine's is there to ask for.
                if Address.sameOrigin(response.response.url, origin) { load() }
                return
            }
        }
        if response.isForMainFrame, mainFrameNavigationByEngine, Address.sameOrigin(response.response.url, origin) {
            #if DEBUG
            Trace.note("Accepted the response as a download")
            #endif
            return decisionHandler(.download)
        }
        Trace.note("Refused a download that a frame offered")
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        files.track(download)
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        #if DEBUG
        Trace.note("WebKit handed the download to the app")
        #endif
        files.track(download)
    }

    // MARK: Loads, errors and the page's process

    /// The app's own load ends here: its navigation actions and its answer, redirects included, all come before.
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        ended(navigation)
        if closed { return left() }
        guard signingIn else { return }
        if Address.sameOrigin(webView.url, origin) {
            #if DEBUG
            Trace.note("WebKit committed the Engine page after sign-in")
            #endif
            return stopSigningIn()
        }
        // Not from startSigningIn: a sign-in that ends by itself has no page of its own, and may lead back to a file.
        webView.configuration.preferences.isFraudulentWebsiteWarningEnabled = true
        if pagesBeforeSignIn == nil { pagesBeforeSignIn = webView.backForwardList.backList.count }
        nameSignIn(webView.url)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        ended(navigation)
        // Opaque from now on, so that WebKit paints the page's own color where it keeps a page clear of the bars.
        webView.isOpaque = true
        followPageColors()
    }

    /// Also where a load ends that another navigation replaced, or that became a download.
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        ended(navigation)
        // The cancellation of the old redirect can arrive after the new load has started.
        if let navigation, navigation === replacedRedirect, interrupted(error as NSError) {
            replacedRedirect = nil
            return
        }
        failed(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        ended(navigation)
        failed(error)
    }

    private func interrupted(_ error: NSError) -> Bool {
        error.domain == NSURLErrorDomain && error.code == NSURLErrorCancelled
            || error.domain == "WebKitErrorDomain" && error.code == 102
    }

    private func ended(_ navigation: WKNavigation?) {
        if let navigation, navigation === engineRequest {
            engineRequest = nil
            engineRequestURL = nil
        }
        if let navigation, navigation === ownLoad { ownLoad = nil }
    }

    /// A page of the Engine that does not load brings the connect screen back, with the reason.
    private func failed(_ error: Error) {
        let error = error as NSError
        // Not failures: a load the app stopped, a page load that became a download, a process that ended (below).
        if interrupted(error) {
            // The way to a sign-in was broken off, and the Engine's page stayed.
            if signingIn, !closed, showsEngine {
                #if DEBUG
                Trace.note("The sign-in ended on a cancelled or interrupted navigation")
                #endif
                stopSigningIn()
            }
            return
        }
        if error.domain == WKError.errorDomain, error.code == WKError.Code.webContentProcessTerminated.rawValue { return }
        Trace.note("The Engine page did not load: \(error.domain) \(error.code)")
        if signingIn, !closed, !Address.sameOrigin(error.userInfo[NSURLErrorFailingURLErrorKey] as? URL, origin) {
            let refused = error.domain == NSURLErrorDomain && error.code == NSURLErrorAppTransportSecurityRequiresSecureConnection
            main?.showConnectScreen(reason: refused ? "insecure" : "sign_in_failed")
            return
        }
        Task { [weak self] in
            guard let self else { return }
            let reason = error.domain == NSURLErrorDomain && phone == nil
                ? await Address.reason(for: URLError(URLError.Code(rawValue: error.code)), at: origin, otherwise: "load_failed")
                : "load_failed"
            if !closed { main?.showConnectScreen(reason: reason) }
        }
    }

    /// iOS ends the page's process when memory runs short, which leaves a blank page. The app loads the Engine again,
    /// and after the third time in two minutes shows the connect screen with an error instead. A page on its way out has
    /// given way to another screen already.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard !closed else { return }
        let now = Date()
        crashes = crashes.filter { now.timeIntervalSince($0) < 120 } + [now]
        phone?.youTube.leave()
        Trace.note("The Engine page's process ended (\(crashes.count) in two minutes)")
        webView.isOpaque = false
        if crashes.count >= 3 {
            main?.showConnectScreen(reason: "crashed")
        } else if webView.url == nil {
            load()
        } else {
            ownLoad = webView.reload()
        }
    }

    // MARK: Signing in

    func webView(
        _ webView: WKWebView,
        didReceive challenge: URLAuthenticationChallenge,
        completionHandler: @escaping Answer
    ) {
        respond(to: challenge, completionHandler)
    }

    /// An HTTP Basic (or Digest) challenge from the saved Engine's origin (its scheme, host and port) opens the app's
    /// sign-in dialog. Any other is cancelled without a dialog: another port of the same host is another service,
    /// which a page can load into a frame, and a proxy is not the Engine. A password the user chose to remember is in
    /// the keychain, for that protection space alone. Other challenges, a server's certificate among them, get the
    /// system's own handling.
    func respond(to challenge: URLAuthenticationChallenge, _ answer: @escaping Answer) {
        let space = challenge.protectionSpace
        guard [NSURLAuthenticationMethodHTTPBasic, NSURLAuthenticationMethodHTTPDigest].contains(space.authenticationMethod)
        else { return answer(.performDefaultHandling, nil) }
        guard !closed, Address.sameOrigin(space, origin) else {
            Trace.note("Cancelled a sign-in that another origin asked for")
            return answer(.cancelAuthenticationChallenge, nil)
        }
        if challenge.previousFailureCount == 0, let remembered = URLCredentialStorage.shared.defaultCredential(for: space),
           let user = remembered.user, let password = remembered.password {
            Trace.note("Signed in with a remembered password")
            return answer(.useCredential, URLCredential(user: user, password: password, persistence: .forSession))
        }
        signIns.append((challenge, answer))
        showNextSignIn()
    }

    private func showNextSignIn() {
        guard !signInShowing, !closed, let first = signIns.first else { return }
        signInShowing = true
        Trace.note("Asked for a sign-in")
        let dialog = SignInViewController(host: first.challenge.protectionSpace.host) { [weak self] entry in
            self?.signedIn(entry)
        }
        topmost().present(dialog, animated: true)
    }

    private func signedIn(_ entry: SignInViewController.Entry?) {
        signInShowing = false
        guard !signIns.isEmpty else { return }
        let first = signIns.removeFirst()
        guard let entry else {
            first.answer(.cancelAuthenticationChallenge, nil)
            return showNextSignIn()
        }
        let space = first.challenge.protectionSpace
        let storage = URLCredentialStorage.shared
        // An unticked box forgets what was remembered for this protection space: the Engine's origin and realm.
        if let stored = storage.credentials(for: space) {
            stored.values.forEach { storage.remove($0, for: space) }
        }
        if entry.remember {
            let kept = URLCredential(user: entry.user, password: entry.password, persistence: .permanent)
            storage.setDefaultCredential(kept, for: space)
        }
        let credential = URLCredential(user: entry.user, password: entry.password, persistence: .forSession)
        first.answer(.useCredential, credential)
        // Requests that asked at the same time for the same sign-in get the same answer.
        let same = signIns.filter { $0.challenge.protectionSpace.isEqual(space) }
        signIns.removeAll { $0.challenge.protectionSpace.isEqual(space) }
        same.forEach { $0.answer(.useCredential, credential) }
        showNextSignIn()
    }

    // MARK: The microphone and other permissions

    /// The microphone alone, for a page of the saved Engine over https, or of the Engine on this phone, in its main
    /// frame, after the system's own prompt. The camera, the camera with the microphone, frames and every other page are refused.
    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        guard type == .microphone, frame.isMainFrame, phone != nil || origin.protocol.lowercased() == "https",
              Address.sameOrigin(origin, self.origin), Address.sameOrigin(frame.securityOrigin, self.origin)
        else {
            let what = type == .microphone ? "microphone" : type == .camera ? "camera" : "camera and microphone"
            let asker = frame.securityOrigin
            let port = asker.port != 0 ? ":\(asker.port)" : ""
            let place = frame.isMainFrame ? "" : " in a frame"
            Trace.note("Refused the \(what) to \(asker.protocol)://\(asker.host)\(port)\(place)")
            return decisionHandler(.deny)
        }
        AVCaptureDevice.requestAccess(for: .audio) { granted in
            DispatchQueue.main.async {
                Trace.note(granted ? "Granted the microphone" : "Refused the microphone: the user said no")
                decisionHandler(granted ? .grant : .deny)
            }
        }
    }

    func webView(
        _ webView: WKWebView,
        requestDeviceOrientationAndMotionPermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        decisionHandler(.deny)
    }

    // MARK: alert(), confirm() and prompt()

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        showPanel(message, from: frame, cancel: false, field: nil) { _, _ in completionHandler() }
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        showPanel(message, from: frame, cancel: true, field: nil) { ok, _ in completionHandler(ok) }
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptTextInputPanelWithPrompt prompt: String,
        defaultText: String?,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (String?) -> Void
    ) {
        showPanel(prompt, from: frame, cancel: true, field: defaultText ?? "") { ok, text in completionHandler(ok ? text : nil) }
    }

    /// One of the page's dialogs in a system alert, which names the site during a sign-in, so that it does not pass for
    /// the app's own. Closing the Engine answers it as cancelled.
    private func showPanel(
        _ message: String, from frame: WKFrameInfo, cancel: Bool, field: String?, _ done: @escaping (Bool, String?) -> Void
    ) {
        guard !closed, closePanel == nil else { return done(false, nil) }
        let site = signingIn ? frame.securityOrigin.host : nil
        let alert = UIAlertController(title: site, message: message, preferredStyle: .alert)
        var answered = false
        let finish = { [weak self, weak alert] (ok: Bool) in
            guard !answered else { return }
            answered = true
            self?.closePanel = nil
            done(ok, alert?.textFields?.first?.text)
        }
        if let field { alert.addTextField { $0.text = field } }
        if cancel { alert.addAction(UIAlertAction(title: Strings.cancel, style: .cancel) { _ in finish(false) }) }
        alert.addAction(UIAlertAction(title: Strings.ok, style: .default) { _ in finish(true) })
        closePanel = { finish(false) }
        topmost().present(alert, animated: true)
    }
}
