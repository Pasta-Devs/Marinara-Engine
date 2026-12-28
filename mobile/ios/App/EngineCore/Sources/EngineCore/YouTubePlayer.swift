import WebKit

/// YouTube's player for the music of the Engine on this phone (#11270). YouTube plays only for a page that says where it
/// is, and WebKit tells no other site the address the interface has, marinara-ui://app. So the app shows the player
/// itself, in a web view over the place the interface keeps free for it, and says who it is the way YouTube asks of an
/// app: the page around the player is a text in the app whose address is made of the app's bundle id
/// (developers.google.com/youtube/terms/required-minimum-functionality, "API Client Identity").
///
/// The interface decides what plays and when (packages/client/src/lib/app-youtube-player.ts). It asks through the app's
/// own addresses (.app/youtube in InterfaceScheme), which only its main frame can, and hears the player at
/// `marinaraYouTube.heard`. It names the place while all of it is seen, and nothing plays without one.
///
/// The player's web view has nothing of the app's: no scheme, no key, no script but the text below, which tells the app
/// numbers. What YouTube stores is kept in memory, apart from the interface's own, and goes with the player.
@MainActor
public final class YouTubePlayer: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    /// What the interface asks. `of` in a place is the page's width then, in points. `id` is the interface's number for the
    /// player it means, so that one that it has replaced neither asks nor says anything more.
    private struct Asked: Decodable {
        struct Place: Decodable, Equatable {
            let left, top, width, height, of: CGFloat
        }

        let what: String
        var id: Int?
        var video: String?
        var to: Double?
        var place: Place?
    }

    /// Opens a link of the player's in the browser.
    public var opens: ((URL) -> Void)?
    private let note: (String) -> Void
    private weak var page: WKWebView?
    private(set) var view: WKWebView?
    private var id: Int?
    private var place: Asked.Place?
    private var isLoading = false
    /// Whether the player is out of sight without the interface's doing: something of the app's own lies over it (a file
    /// picker, a save dialog, an alert), or its place is from before a turn. It does not play then.
    private var isCovered = false
    private var watch: Timer?
    #if DEBUG
    /// For the checks: a script in the place of YouTube's, so that nothing asks YouTube.
    var standIn: String?
    #endif

    init(note: @escaping (String) -> Void) {
        self.note = note
    }

    // MARK: What the interface asks

    /// Whether it was asked something it does.
    func answer(_ bytes: Data, from page: WKWebView) -> Bool {
        guard let asked = try? JSONDecoder().decode(Asked.self, from: bytes) else { return false }
        guard ["place", "open"].contains(asked.what) || asked.id == id else { return false }
        switch asked.what {
        case "place":
            self.page = page
            place = asked.place.flatMap { Self.isPlace($0, in: page) ? $0 : nil }
            if place == nil { run("pauseVideo()") }
            fit()
            return place != nil || asked.place == nil
        case "open":
            guard place != nil else { return false }
            id = asked.id
            open(over: page)
        case "load":
            guard place != nil, let video = asked.video, Self.isVideo(video) else { return false }
            run("\(isCovered ? "cue" : "load")VideoById('\(video)')")
        case "play":
            guard place != nil, !isCovered else { return false }
            run("playVideo()")
        case "pause":
            run("pauseVideo()")
        case "seek":
            guard let to = asked.to, to.isFinite, to >= 0 else { return false }
            run("seekTo(\(to), true)")
        case "close":
            close()
        default:
            return false
        }
        return true
    }

    /// Inside the page, and no smaller than YouTube allows.
    private static func isPlace(_ place: Asked.Place, in page: WKWebView) -> Bool {
        place.width >= 199.5 && place.height >= 199.5
            && page.bounds.insetBy(dx: -1, dy: -1).contains(CGRect(x: place.left, y: place.top, width: place.width, height: place.height))
    }

    private static func isVideo(_ id: String) -> Bool {
        id.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) != nil
    }

    private func run(_ call: String) {
        view?.evaluateJavaScript("player.\(call)", completionHandler: nil)
    }

    /// The player is ready, its state and its error in YouTube's own numbers, and whether it is covered (`isCovered`).
    /// The error 0 is the app's: there is no player any more.
    private func tell(_ what: String, _ value: Int) {
        page?.evaluateJavaScript(
            "window.marinaraYouTube?.heard?.({ id: \(id ?? 0), \(what): \(value) })", completionHandler: nil)
    }

    // MARK: The web view

    private func open(over page: WKWebView) {
        close()
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.mediaTypesRequiringUserActionForPlayback = []
        // It asks a service of the system about each address. This web view shows one site.
        configuration.preferences.isFraudulentWebsiteWarningEnabled = false
        #if os(iOS)
        configuration.allowsInlineMediaPlayback = true
        // It would play on over other apps.
        configuration.allowsPictureInPictureMediaPlayback = false
        #endif
        // WebKit keeps a handler for as long as the web view lives, and `close` lets go of both.
        configuration.userContentController.add(self, name: "player")
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = self
        view.uiDelegate = self
        view.allowsLinkPreview = false
        #if os(iOS)
        view.isOpaque = false
        view.backgroundColor = .black
        view.scrollView.isScrollEnabled = false
        // Only while one scroll view takes it does a tap on the status bar scroll the interface to its top.
        view.scrollView.scrollsToTop = false
        view.scrollView.contentInsetAdjustmentBehavior = .never
        #endif
        #if DEBUG
        if #available(iOS 16.4, macOS 13.3, *) { view.isInspectable = true }
        #endif
        self.view = view
        // Beside the interface's web view and not in it: with another web view in it, the interface kept its old height after
        // an iPad turned (iPadOS 27.3).
        page.superview?.addSubview(view)
        fit()
        isLoading = true
        view.loadHTMLString(html, baseURL: Self.address)
        #if os(iOS)
        watch = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.look() }
        }
        #endif
    }

    /// The player goes, with everything YouTube stored.
    public func close() {
        watch?.invalidate()
        (watch, isCovered) = (nil, false)
        view?.configuration.userContentController.removeScriptMessageHandler(forName: "player")
        view?.removeFromSuperview()
        view = nil
    }

    /// The interface's page goes, or another one comes in its place.
    public func leave() {
        close()
        (place, page) = (nil, nil)
    }

    /// Puts the player over its place. After a turn of the phone, or a new width of the window, the place is another one,
    /// and the player is out of sight and pauses until the interface has named it.
    public func fit() {
        guard let view else { return }
        guard let place, let page, abs(place.of - page.bounds.width) < 1 else {
            view.isHidden = true
            if place != nil { cover(true) }
            return
        }
        let frame = CGRect(x: place.left, y: place.top, width: place.width, height: place.height)
        view.frame = page.convert(frame, to: view.superview)
        view.isHidden = false
        #if os(iOS)
        look()
        #else
        cover(false)
        #endif
    }

    private func cover(_ covered: Bool) {
        guard covered != isCovered else { return }
        isCovered = covered
        tell("covered", covered ? 1 : 0)
        if covered { run("pauseVideo()") }
    }

    #if os(iOS)
    /// The interface sees what of its own covers the player, and the app what of the app's does. An alert of the page's
    /// stops the page's scripts, so the app pauses the player itself.
    private func look() {
        guard let view, !view.isHidden, let window = view.window else { return }
        let top = window.hitTest(view.convert(CGPoint(x: view.bounds.midX, y: view.bounds.midY), to: window), with: nil)
        cover(top?.isDescendant(of: view) != true)
    }
    #endif

    // MARK: The page around YouTube's player

    private static let address = URL(string: "https://\((Bundle.main.bundleIdentifier ?? "net.marinaraengine.app").lowercased())/")

    private var html: String {
        var script = "<script src=\"https://www.youtube.com/iframe_api\" onerror=\"tell({ error: 0 })\"></script>"
        var policy = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' https://www.youtube.com; "
            + "frame-src https://www.youtube.com"
        #if DEBUG
        // Its sound is its own, where YouTube's is in YouTube's frame.
        if let standIn { (script, policy) = ("<script>\(standIn)</script>", policy + "; media-src data:") }
        #endif
        return """
            <!doctype html>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <meta http-equiv="Content-Security-Policy" content="\(policy)">
            <style>html, body, #player { margin: 0; width: 100%; height: 100%; border: 0; overflow: hidden; background: #000 }</style>
            <div id="player"></div>
            <script>
            const tell = (what) => webkit.messageHandlers.player.postMessage(what);
            let player;
            function onYouTubeIframeAPIReady() {
              player = new YT.Player("player", {
                width: "100%",
                height: "100%",
                playerVars: { autoplay: 1, playsinline: 1, modestbranding: 1, rel: 0 },
                events: {
                  onReady: () => tell({ ready: 1 }),
                  onStateChange: ({ data }) => tell({ state: data }),
                  onError: ({ data }) => tell({ error: data }),
                },
              });
            }
            </script>
            \(script)
            """
    }

    /// What the player does, for the interface: numbers, from the page around the player alone.
    public func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.webView === view, message.frameInfo.isMainFrame, let said = message.body as? [String: Any] else { return }
        for what in ["ready", "state", "error"] {
            guard let value = said[what] as? Int else { continue }
            #if DEBUG
            note("YouTube's player: \(what) \(value)")
            #endif
            // YouTube's script did not load.
            if what == "error", value == 0 { close() }
            tell(what, value)
        }
    }

    // MARK: Where it may go

    /// The page around the player loads once and stays. A frame in it is YouTube's own (the page's policy), and a link
    /// opens in the browser.
    public func webView(
        _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard !action.shouldPerformDownload, let url = action.request.url else { return decisionHandler(.cancel) }
        guard let frame = action.targetFrame, !frame.isMainFrame else {
            let first = isLoading && action.targetFrame != nil
            isLoading = false
            if !first, action.navigationType == .linkActivated { openOutside(url) }
            return decisionHandler(first ? .allow : .cancel)
        }
        decisionHandler(["https", "about", "blob", "data"].contains(url.scheme?.lowercased() ?? "") ? .allow : .cancel)
    }

    public func webView(
        _ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
        decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void
    ) {
        decisionHandler(response.canShowMIMEType ? .allow : .cancel)
    }

    /// YouTube's logo and its links ask for a new window.
    public func webView(
        _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = action.request.url { openOutside(url) }
        return nil
    }

    private func openOutside(_ url: URL) {
        guard url.scheme?.lowercased() == "https" else { return }
        note("A link of YouTube's opens in the browser")
        #if DEBUG
        if standIn != nil { return }
        #endif
        opens?(url)
    }

    public func webView(
        _ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        decisionHandler(.deny)
    }

    /// iOS ended its process, as it does when memory runs short. The next song, or Play, makes another.
    public func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard webView === view else { return }
        note("The process of YouTube's player ended")
        close()
        tell("error", 0)
    }
}
