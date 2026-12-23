#if DEBUG
import EngineCore
import UIKit
import WebKit

/// A test hook for the checks (AppUITests, mobile/scripts/ios-device-files.mjs, ios-http.mjs and ios-interface.mjs), in
/// debug builds only: release builds compile none of this file, and the Mobile App workflow checks that a release build holds none of its
/// text. It starts only when the app is launched with MARINARA_DRIVER_PORT in its environment, and then answers HTTP on
/// that port on the loopback interface (DriverServer in EngineCore):
///
///   POST /js     {"target": "engine" | "connect", "script": "<a function body>", "given": "<a text for it>"}  runs it
///                in that page, like the page's own script, and answers {"value": ...} or {"error": "..."}
///   GET  /state  what the app shows, its log lines, the files that reached the save dialog and the status bar
///   POST /kill   ends the Engine page's process, as iOS does when memory runs short
///   POST /show-connect  shows the connect screen, as Change server does (the test checks the quick action itself once)
///   POST /download {"url": "..."}  downloads that address in the Engine's web view as the app's own download, past
///                the check of who offered it, so that only the check of where its answer came from applies
///   /core/...    the core's page (CoreDriver in EngineCore)
///   /interface/...  the Engine on this phone, with its interface (InterfaceDriver in EngineCore)
///
/// The UI test taps, types and reads the screen itself; this is for what it cannot see: the pages' scripts and the
/// app's own state.
@MainActor
enum DebugDriver {
    private static var server: DriverServer?
    /// The driver of the core's page, a CoreDriver, from the first request for it: making it opens the Engine's files.
    private static var core: Any?
    /// The driver of the Engine on this phone, an InterfaceDriver, from the first request for it.
    private static var interface: Any?

    static func startIfAsked(main: MainViewController) {
        guard let port = ProcessInfo.processInfo.environment["MARINARA_DRIVER_PORT"] else { return }
        server = DriverServer(port: port) { method, path, input, reply in
            handle(method, path, input, main: main, reply)
        }
        if server != nil { Trace.note("The test driver listens on port \(port)") }
    }

    private static func handle(
        _ method: String, _ path: String, _ input: [String: Any], main: MainViewController,
        _ reply: @escaping DriverServer.Reply
    ) {
        if path.hasPrefix("/core/") {
            guard #available(iOS 17.4, *) else { return reply(404, ["error": "The core needs iOS 17.4"]) }
            let core = core as? CoreDriver ?? CoreDriver(
                files: .app, http: .app, own: Bundle.main.url(forResource: "core", withExtension: nil), note: Trace.note,
                show: { [weak main] page in main?.holdCore(page.webView) })
            self.core = core
            return core.answer(method, path, input, reply)
        }
        if path.hasPrefix("/interface/") {
            guard #available(iOS 17.4, *) else { return reply(404, ["error": "The core needs iOS 17.4"]) }
            let interface = interface as? InterfaceDriver ?? InterfaceDriver(
                make: {
                    LocalEngine.Files.app.flatMap {
                        LocalEngine(files: $0, plugins: [DeviceFilesPlugin.app, HostHttpPlugin.app], note: Trace.note)
                    }
                },
                show: { [weak main] engine in main?.openThisPhone(engine) },
                view: { [weak main] in main?.engine?.webView })
            self.interface = interface
            return interface.answer(method, path, input, reply)
        }
        switch (method, path) {
        case ("GET", "/state"):
            reply(200, state(main))
        case ("POST", "/js"):
            let webView = input["target"] as? String == "connect" ? main.connect.webView : main.engine?.webView
            guard let webView, input["script"] is String else {
                return reply(404, ["error": "That page is not open"])
            }
            DriverServer.run(input, in: webView, reply)
        case ("POST", "/kill"):
            let kill = NSSelectorFromString("_killWebContentProcess")
            guard let webView = main.engine?.webView, webView.responds(to: kill) else {
                return reply(404, ["error": "No Engine page to end"])
            }
            webView.perform(kill)
            reply(200, ["killed": true])
        case ("POST", "/show-connect"):
            main.showConnectScreen(reason: nil)
            reply(200, ["shown": true])
        case ("POST", "/download"):
            guard let engine = main.engine, let url = (input["url"] as? String).flatMap(URL.init(string:)) else {
                return reply(404, ["error": "No Engine page or no address"])
            }
            engine.startDownload(url)
            reply(200, ["started": true])
        default:
            reply(404, ["error": "No such request"])
        }
    }

    private static func state(_ main: MainViewController) -> [String: Any] {
        let style = main.view.window?.windowScene?.statusBarManager?.statusBarStyle
        let insets = main.view.safeAreaInsets
        var presented = ""
        if var top = main.presentedViewController ?? main.engine?.presentedViewController {
            while let next = top.presentedViewController { top = next }
            presented = String(describing: type(of: top))
        }
        return [
            "front": main.engine == nil ? "connect" : "engine",
            "engineURL": main.engine?.webView.url?.absoluteString ?? "",
            "engineUserScripts": main.engine?.webView.configuration.userContentController.userScripts.count ?? -1,
            "engineTop": main.engine.map { $0.webView.convert(CGPoint.zero, to: nil).y } ?? -1,
            "statusBarText": style == .darkContent ? "dark" : style == .lightContent ? "light" : "default",
            "presented": presented,
            "safeArea": ["top": insets.top, "left": insets.left, "bottom": insets.bottom, "right": insets.right],
            "rememberedPasswords": URLCredentialStorage.shared.allCredentials.count,
            "lines": Trace.lines,
            "reached": SavedFiles.reached,
        ]
    }
}
#endif
