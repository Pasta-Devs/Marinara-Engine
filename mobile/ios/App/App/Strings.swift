import Foundation

/// The app's own native text. The connect screen's text is in mobile/connect/strings.mjs, and the quick action's
/// title and the permission prompts' reasons are in Info.plist.
enum Strings {
    static let signInTitle = text("sign_in_title", "Sign in")
    static func signInMessage(_ host: String) -> String {
        String(format: text("sign_in_message", "%@ asks for a username and password."), host)
    }
    static let signInUser = text("sign_in_user", "Username")
    static let signInPassword = text("sign_in_password", "Password")
    static let signInRemember = text("sign_in_remember", "Remember on this phone")
    static let signInButton = text("sign_in_button", "Sign in")
    /// What VoiceOver says for the bar above a sign-in page on another site. The bar shows the host name alone.
    static func signInBar(_ host: String) -> String {
        String(format: text("sign_in_bar_host", "Signing in at %@"), host)
    }
    static let back = text("back", "Back")
    static let cancel = text("cancel", "Cancel")
    static let ok = text("ok", "OK")
    static func saveFailed(_ name: String) -> String {
        String(format: text("save_failed", "Could not save %@."), name)
    }

    /// What iOS shows while the app finishes a reply in the background (BackgroundWork).
    static let workTitle = text("work_title", "Finishing what you started")
    static let workSubtitle = text("work_subtitle", "It will be ready when you come back.")
    /// The notification that a reply is ready, below the character's name (ReplyNotifications).
    static let replyText = text("reply_text", "Open Marinara to read it.")

    private static func text(_ key: String, _ value: String) -> String {
        NSLocalizedString(key, value: value, comment: "")
    }
}
