#if DEBUG
import EngineCore
import UIKit
import UserNotifications
import WebKit

/// A test hook for the checks (AppUITests, mobile/scripts/ios-device-files.mjs, ios-http.mjs and ios-interface.mjs), in
/// debug builds only: release builds compile none of this file, and mobile/scripts/check-ios-release.sh sees to that. It
/// starts only when the app is launched with MARINARA_DRIVER_PORT in its environment, and then answers HTTP on that port
/// on the loopback interface (DriverServer in EngineCore):
///
///   POST /js     {"target": "engine" | "connect" | "core", "script": "<a function body>", "given": "<a text for it>"}
///                runs it in that page, like the page's own script, and answers {"value": ...} or {"error": "..."}
///   GET  /state  what the app shows, its log lines, its processes and when it started, the files that reached the save
///                dialog and the status bar
///   GET  /notifications  the app's notifications that iOS shows now (ReplyNotifications)
///   POST /kill   {"target": ...}  ends that page's process, as iOS does when memory runs short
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
                files: .app, http: .app, secrets: .app, own: Bundle.main.url(forResource: "core", withExtension: nil),
                note: Trace.note,
                show: { [weak main] page in main?.holdCore(page.webView) })
            self.core = core
            return core.answer(method, path, input, reply)
        }
        if path.hasPrefix("/interface/") {
            guard #available(iOS 17.4, *) else { return reply(404, ["error": "The core needs iOS 17.4"]) }
            let interface = interface as? InterfaceDriver ?? InterfaceDriver(
                make: {
                    EngineFiles.app.flatMap {
                        LocalEngine(files: $0, plugins: LocalEngine.appPlugins, note: Trace.note)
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
        case ("GET", "/notifications"):
            Task {
                let shown = await UNUserNotificationCenter.current().deliveredNotifications().map(\.request)
                reply(200, ["shown": shown.map { ["id": $0.identifier, "title": $0.content.title, "body": $0.content.body] }])
            }
        case ("POST", "/js"):
            guard let webView = page(input, of: main), input["script"] is String else {
                return reply(404, ["error": "That page is not open"])
            }
            DriverServer.run(input, in: webView, reply)
        case ("POST", "/kill"):
            let kill = NSSelectorFromString("_killWebContentProcess")
            guard let webView = page(input, of: main), webView.responds(to: kill) else {
                return reply(404, ["error": "No such page to end"])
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

    private static func page(_ input: [String: Any], of main: MainViewController) -> WKWebView? {
        switch input["target"] as? String {
        case "connect": return main.connect.webView
        case "core": return main.core
        default: return main.engine?.webView
        }
    }

    private static func state(_ main: MainViewController) -> [String: Any] {
        let style = main.view.window?.windowScene?.statusBarManager?.statusBarStyle
        let insets = main.view.safeAreaInsets
        let size = main.engine?.webView.bounds.size ?? .zero
        let fullscreen = main.engine?.webView.fullscreenState ?? .notInFullscreen
        var presented = ""
        if var top = main.presentedViewController ?? main.engine?.presentedViewController {
            while let next = top.presentedViewController { top = next }
            presented = String(describing: type(of: top))
        }
        return [
            "front": main.engine == nil ? "connect" : "engine",
            "engineURL": main.engine?.webView.url?.absoluteString ?? "",
            "launchedAt": launchedAt,
            "processes": ["app": Int(getpid()), "core": process(of: main.core), "interface": process(of: main.engine?.webView)],
            "engineUserScripts": main.engine?.webView.configuration.userContentController.userScripts.count ?? -1,
            "fraudWarning": main.engine?.webView.configuration.preferences.isFraudulentWebsiteWarningEnabled ?? false,
            "engineTop": main.engine.map { $0.webView.convert(CGPoint.zero, to: nil).y } ?? -1,
            "engineSize": ["width": size.width, "height": size.height],
            "engineFullscreen": fullscreen == .inFullscreen ? "yes" : fullscreen == .notInFullscreen ? "no" : "changing",
            "statusBarText": style == .darkContent ? "dark" : style == .lightContent ? "light" : "default",
            "presented": presented,
            "safeArea": ["top": insets.top, "left": insets.left, "bottom": insets.bottom, "right": insets.right],
            "rememberedPasswords": URLCredentialStorage.shared.allCredentials.count,
            "lines": Trace.lines,
            "reached": SavedFiles.reached,
            "temporary": temporaryFiles,
        ]
    }

    /// The files in the app's temporary folder, with their sizes: what a save, a share or a pick left there.
    private static var temporaryFiles: [String: Int] {
        let folder = FileManager.default.temporaryDirectory
        var files: [String: Int] = [:]
        for path in FileManager.default.subpaths(atPath: folder.path) ?? [] {
            let about = try? FileManager.default.attributesOfItem(atPath: folder.appendingPathComponent(path).path)
            if about?[.type] as? FileAttributeType == .typeRegular { files[path] = about?[.size] as? Int ?? 0 }
        }
        return files
    }

    /// When iOS started the app's process, in ms since 1970.
    private static var launchedAt: Double {
        var info = kinfo_proc()
        var size = MemoryLayout<kinfo_proc>.stride
        var name = [CTL_KERN, KERN_PROC, KERN_PROC_PID, getpid()]
        guard sysctl(&name, 4, &info, &size, nil, 0) == 0 else { return 0 }
        let start = info.kp_proc.p_un.__p_starttime
        return Double(start.tv_sec) * 1000 + Double(start.tv_usec) / 1000
    }

    private static func process(of page: WKWebView?) -> Int {
        (page?.value(forKey: "_webProcessIdentifier") as? NSNumber)?.intValue ?? 0
    }
}
#endif
