#if DEBUG
import Foundation
import WebKit

/// What mobile/scripts/ios-interface.mjs asks of the Engine on this phone, through the driver (DriverServer), in debug
/// builds only:
///
///   POST /interface/open  {"unguarded": bool}  starts the core and shows the interface on it, in the place of one before.
///                         With "unguarded" the content rule for frames is left out, so that a check sees what the rest
///                         holds back on its own
///   POST /interface/js    {"script": "<a function body>", "given": "<a text for it>"}  runs it in the interface
///   GET  /interface/state the processes, the core's state, and each request's wait and answer time since the last state
///   GET  /interface/stats what the relay and the core's page hold, now and at most since the last stats
///   POST /interface/kill  {"page": "core" | "interface"}  ends that page's process, as iOS does when memory runs short
///   POST /interface/close closes the Engine on this phone
@available(iOS 17.4, macOS 14.4, *)
@MainActor
public final class InterfaceDriver {
    private let files: LocalEngine.Files?
    private let plugins: [CorePlugin]
    private let note: (String) -> Void
    private let show: (LocalEngine) -> Void
    private let view: () -> WKWebView?
    private weak var engine: LocalEngine?
    private var requests: [[String: Any]] = []

    /// `files` are nil when the app holds no Engine. `show` starts the engine and shows its interface; `view` is the
    /// interface's web view while it shows.
    public init(
        files: LocalEngine.Files?, plugins: [CorePlugin], note: @escaping (String) -> Void,
        show: @escaping (LocalEngine) -> Void, view: @escaping () -> WKWebView?
    ) {
        (self.files, self.plugins, self.note, self.show, self.view) = (files, plugins, note, show, view)
    }

    public func answer(_ method: String, _ path: String, _ input: [String: Any], _ reply: @escaping DriverServer.Reply) {
        if (method, path) == ("POST", "/interface/open") {
            guard let files, let engine = LocalEngine(files: files, plugins: plugins, note: note) else {
                return reply(404, ["error": "The app holds no Engine"])
            }
            self.engine?.close()
            self.engine = engine
            engine.leavesRuleOut = input["unguarded"] as? Bool ?? false
            engine.relay.onTimed = { [weak self] path, waited, headed in
                guard let self, requests.count < 2000 else { return }
                requests.append(["path": path, "waitedMs": waited * 1000, "headedMs": headed * 1000])
            }
            show(engine)
            return reply(200, ["opened": true])
        }
        guard let engine, let view = view() else { return reply(404, ["error": "The interface is not open"]) }
        switch (method, path) {
        case ("POST", "/interface/js"):
            DriverServer.run(input, in: view, reply)
        case ("GET", "/interface/state"):
            reply(200, [
                "app": Int(getpid()), "core": Self.process(of: engine.coreView), "interface": Self.process(of: view),
                "state": engine.state.name, "reason": engine.state.reason ?? "", "address": view.url?.absoluteString ?? "",
                "requests": requests,
            ])
            requests = []
        case ("GET", "/interface/stats"):
            engine.relay.stats { stats in reply(200, stats ?? ["error": "The core's page did not answer"]) }
        case ("POST", "/interface/kill"):
            let kill = NSSelectorFromString("_killWebContentProcess")
            (input["page"] as? String == "core" ? engine.coreView : view).perform(kill)
            reply(200, ["killed": true])
        case ("POST", "/interface/close"):
            engine.close()
            reply(200, ["closed": true])
        default:
            reply(404, ["error": "No such request"])
        }
    }

    private static func process(of view: WKWebView) -> Int {
        (view.value(forKey: "_webProcessIdentifier") as? NSNumber)?.intValue ?? 0
    }
}
#endif
