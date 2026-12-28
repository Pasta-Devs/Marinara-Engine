import UIKit

/// The app's icon, which the person chooses in the Engine's client (Settings > Appearance). iOS keeps the choice, also when
/// the app is updated, and shows a message of its own after each change. Xcode builds the icons to choose from out of
/// AppIcons/ and lists them in the app's Info.plist, where this finds their names.
@MainActor
enum AppIcon {
    /// The icon the app has until the person chooses, for which iOS has no name.
    private static let first = "Default"

    private static let others: [String] = {
        let icons = Bundle.main.infoDictionary?["CFBundleIcons"] as? [String: Any]
        return (icons?["CFBundleAlternateIcons"] as? [String: Any])?.keys.sorted() ?? []
    }()

    private static var current: String {
        UIApplication.shared.supportsAlternateIcons ? UIApplication.shared.alternateIconName ?? first : ""
    }

    /// Takes the icon that the page names, when the app has one of that name. Answers with the icons there are and the one
    /// that shows then, which is the one before when iOS refused.
    static func choose(_ name: String?) async -> [String: Any] {
        if let name, name != current {
            if name == first || others.contains(name) {
                do {
                    try await UIApplication.shared.setAlternateIconName(name == first ? nil : name)
                } catch {
                    Trace.note("iOS did not change the icon: \(error)")
                }
            } else {
                Trace.note("Refused an icon that the app does not have")
            }
        }
        return ["icons": [first] + others, "current": current]
    }
}
