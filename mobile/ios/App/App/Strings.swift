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
    static let cancel = text("cancel", "Cancel")
    static let ok = text("ok", "OK")
    static func saveFailed(_ name: String) -> String {
        String(format: text("save_failed", "Could not save %@."), name)
    }

    private static func text(_ key: String, _ value: String) -> String {
        NSLocalizedString(key, value: value, comment: "")
    }
}
