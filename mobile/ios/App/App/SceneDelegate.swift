import UIKit

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    /// The Home Screen quick action in Info.plist (UIApplicationShortcutItems).
    static let changeServer = "net.marinaraengine.app.change-server"

    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let main = MainViewController()
        // Change server, picked while the app was not running: the connect screen waits for a tap.
        if connectionOptions.shortcutItem?.type == Self.changeServer { main.autoConnect = false }
        let window = UIWindow(windowScene: scene)
        window.backgroundColor = .appBackground
        window.rootViewController = main
        window.makeKeyAndVisible()
        self.window = window
        #if DEBUG
        DebugDriver.startIfAsked(main: main)
        #endif
    }

    func sceneDidEnterBackground(_ scene: UIScene) {
        (window?.rootViewController as? MainViewController)?.enteredBackground()
    }

    func windowScene(
        _ windowScene: UIWindowScene,
        performActionFor shortcutItem: UIApplicationShortcutItem,
        completionHandler: @escaping (Bool) -> Void
    ) {
        guard shortcutItem.type == Self.changeServer, let main = window?.rootViewController as? MainViewController else {
            return completionHandler(false)
        }
        main.showConnectScreen(reason: nil)
        completionHandler(true)
    }
}
