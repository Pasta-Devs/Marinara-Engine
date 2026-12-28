#if DEBUG
import Foundation
import WebKit

/// What mobile/scripts/ios-interface.mjs asks of the Engine on this phone, through the driver (DriverServer), in debug
/// builds only:
///
///   POST /interface/open  {"unguarded": bool, "noPolicy": bool, "script": "...", "loseLink": bool}  starts the core and
///                         shows the interface on it, in the place of one before. "unguarded" leaves the content rule for
///                         frames out, so that a check sees what the rest holds back on its own, and "noPolicy" the
///                         client's content security policy, which lets no other site's frame load. "script" runs in the
///                         page before its own, and "youTube" in the place of YouTube's script. "loseLink" tells the Engine before it, as that one closes, that its
///                         core's page gave its link up
///   POST /interface/js    {"script": "<a function body>", "given": "<a text for it>", "page": "core"}  runs it in the
///                         interface, or with "page" in the core's page or in the one around YouTube's player ("youTube")
///   GET  /interface/youtube  whether that player is there and in sight, where, and whether it keeps what YouTube stores
///   GET  /interface/state the processes, the core's state and when it was ready, how many files of its own the interface
///                         asked for, and the core's requests since the last state: each one's wait and answer time, and whether it came as the interface's own
///   POST /interface/refuse-rule  has the content rule refused for the web view that asks for it next, a second later
///   GET  /interface/stats what the relay and the core's page hold, now and at most since the last stats
@available(iOS 17.4, macOS 14.4, *)
@MainActor
public final class InterfaceDriver {
    private let make: () -> LocalEngine?
    private let show: (LocalEngine) -> Void
    private let view: () -> WKWebView?
    private weak var engine: LocalEngine?
    private var requests: [[String: Any]] = []

    /// `make` answers nil when the app holds no Engine. `show` closes the engine that shows, starts the new one and shows
    /// its interface; `view` is the interface's web view while it shows.
    public init(
        make: @escaping () -> LocalEngine?, show: @escaping (LocalEngine) -> Void, view: @escaping () -> WKWebView?
    ) {
        (self.make, self.show, self.view) = (make, show, view)
    }

    public func answer(_ method: String, _ path: String, _ input: [String: Any], _ reply: @escaping DriverServer.Reply) {
        if (method, path) == ("POST", "/interface/open") {
            guard let engine = make() else { return reply(404, ["error": "The app holds no Engine"]) }
            let before = self.engine
            self.engine = engine
            engine.check = .init(
                leavesRuleOut: input["unguarded"] as? Bool ?? false, leavesPolicyOut: input["noPolicy"] as? Bool ?? false,
                script: input["script"] as? String ?? "", youTube: input["youTube"] as? String)
            requests = []
            engine.relay.onTimed = { [weak self] request, own, waited, headed in
                guard let self, requests.count < 2000 else { return }
                requests.append(["request": request, "own": own, "waitedMs": waited * 1000, "headedMs": headed * 1000])
            }
            show(engine)
            if input["loseLink"] as? Bool == true { before?.relay.onBroken?() }
            return reply(200, ["opened": true])
        }
        if (method, path) == ("POST", "/interface/refuse-rule") {
            LocalEngine.refusesRule = true
            return reply(200, ["set": true])
        }
        guard let engine, let view = view() else { return reply(404, ["error": "The interface is not open"]) }
        switch (method, path) {
        case ("POST", "/interface/js"):
            let page = input["page"] as? String
            guard let asked = page == "youTube" ? engine.youTube.view : page == "core" ? engine.coreView : view else {
                return reply(404, ["error": "There is no player"])
            }
            DriverServer.run(input, in: asked, reply)
        case ("GET", "/interface/youtube"):
            guard let player = engine.youTube.view else { return reply(200, ["shown": false, "there": false]) }
            let place = view.convert(player.bounds, from: player)
            reply(200, [
                "there": true, "shown": !player.isHidden, "place": [place.minX, place.minY, place.width, place.height],
                "address": player.url?.absoluteString ?? "",
                "keeps": player.configuration.websiteDataStore.isPersistent,
            ])
        case ("GET", "/interface/state"):
            reply(200, [
                "app": Int(getpid()), "core": Self.process(of: engine.coreView), "interface": Self.process(of: view),
                "state": engine.state.name, "reason": engine.state.reason ?? "", "address": view.url?.absoluteString ?? "",
                "readyAt": (engine.relay.readyAt?.timeIntervalSince1970 ?? 0) * 1000, "filesAsked": engine.scheme.filesAsked,
                "requests": requests,
            ])
            requests = []
        case ("GET", "/interface/stats"):
            engine.relay.stats { stats in reply(200, stats ?? ["error": "The core's page did not answer"]) }
        default:
            reply(404, ["error": "No such request"])
        }
    }

    private static func process(of view: WKWebView) -> Int {
        (view.value(forKey: "_webProcessIdentifier") as? NSNumber)?.intValue ?? 0
    }
}
#endif
