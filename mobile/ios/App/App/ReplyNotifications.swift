import UIKit
import UserNotifications
import WebKit

/// The notification that a reply is ready, and the Engine's page's way to it (engine-page.js). The Engine's client decides
/// which replies get one, by its System Notifications settings, names the chat's character in the title, and has the app
/// ask for the permission as the person turns a switch on. The app decides the rest: it hears the Engine's own page in
/// its main frame alone, shows no notification unless it is in the background, and takes nothing else the page says of
/// the reply. The title and the tag are the page's own text, so they lose what is not plain text and end at a length, and
/// a page gets a few notifications a minute. A tap opens the app where it was, and tells it nothing. The page's way to the
/// app's icon is the same one (AppIcon).
@MainActor
final class ReplyNotifications: NSObject, WKScriptMessageHandlerWithReply {
    /// A world of the app's own: the page and its frames find no message handler in theirs.
    private static let world = WKContentWorld.world(name: "Marinara Engine")
    private static let handler = "marinaraNotifications"
    private static let maxTitle = 100
    private static let maxTag = 120
    /// The most notifications a page gets in a minute.
    private static let most = 10

    weak var engine: EngineViewController?
    private let controller: WKUserContentController
    private var isOffered = false
    /// When each notification of the last minute was shown.
    private var shown: [Date] = []

    init(controller: WKUserContentController) {
        self.controller = controller
        super.init()
    }

    /// Before the web view loads its first page.
    func open() {
        controller.addScriptMessageHandler(self, contentWorld: Self.world, name: Self.handler)
        offer(true)
    }

    /// As the app takes the web view away: WebKit keeps a handler, and all that it holds, until it is told to let go.
    func close() {
        controller.removeScriptMessageHandler(forName: Self.handler, contentWorld: Self.world)
    }

    /// Whether the pages that load from now on get the script. Those of a sign-in on another site do not. The Engine on
    /// this phone, whose web view has a script of its own too, leads to no such site.
    func offer(_ offers: Bool) {
        guard offers != isOffered else { return }
        isOffered = offers
        guard offers else { return controller.removeAllUserScripts() }
        guard let file = Bundle.main.url(forResource: "engine-page", withExtension: "js"),
              let source = try? String(contentsOf: file, encoding: .utf8)
        else { return Trace.note("The app has no script for the Engine's page") }
        for world in [Self.world, .page] {
            controller.addUserScript(
                WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: world))
        }
    }

    /// Answers with the permission as it is then, in a browser's words: "granted", "denied", or "default" while iOS has
    /// not asked the person.
    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage,
        replyHandler: @escaping (Any?, String?) -> Void
    ) {
        guard let engine, !engine.closed, message.frameInfo.isMainFrame,
              Address.sameOrigin(message.frameInfo.securityOrigin, engine.origin), let said = message.body as? [String: Any]
        else { return replyHandler(nil, "Only the Engine's page notifies") }
        let isAway = UIApplication.shared.applicationState == .background
        Task {
            // The same script brings the page's choice of an icon for the app.
            if said["type"] as? String == "icon" { return replyHandler(await AppIcon.choose(said["icon"] as? String), nil) }
            switch said["type"] as? String {
            case "ask":
                do {
                    _ = try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
                } catch {
                    // The page then hears "default", and can ask again.
                    Trace.note("iOS did not ask about notifications: \(error)")
                }
            case "notify" where isAway:
                await show(said["title"] as? String ?? "", tag: said["tag"] as? String ?? "")
            default:
                break
            }
            switch await UNUserNotificationCenter.current().notificationSettings().authorizationStatus {
            case .notDetermined: replyHandler("default", nil)
            case .denied: replyHandler("denied", nil)
            default: replyHandler("granted", nil)
            }
        }
    }

    /// Shows one, in the place of an earlier one with the same tag, and with a sound again.
    private func show(_ title: String, tag: String) async {
        let content = UNMutableNotificationContent()
        content.title = Self.plain(title, Self.maxTitle)
        content.body = Strings.replyText
        content.sound = .default
        guard !content.title.isEmpty else { return }
        shown = shown.filter { $0.timeIntervalSinceNow > -60 }
        guard shown.count < Self.most else { return Trace.note("Refused a notification: \(Self.most) in a minute") }
        shown.append(Date())
        do {
            try await UNUserNotificationCenter.current().add(
                UNNotificationRequest(identifier: "reply " + Self.plain(tag, Self.maxTag), content: content, trigger: nil))
        } catch {
            Trace.note("iOS refused a notification: \(error)")
        }
    }

    /// A page's text on one line, `most` characters at most: without control characters, and without those that turn the
    /// direction of the text around them.
    private static func plain(_ text: String, _ most: Int) -> String {
        let line = text.replacingOccurrences(
            of: "[\\p{Cc}\\p{Zl}\\p{Zp}\\u202A-\\u202E\\u2066-\\u2069]+", with: " ", options: .regularExpression)
        return String(line.trimmingCharacters(in: .whitespaces).prefix(most))
    }
}
