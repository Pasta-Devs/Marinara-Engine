import UIKit

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    /// The Home Screen quick action in Info.plist (UIApplicationShortcutItems).
    static let changeServer = "net.marinaraengine.app.change-server"

    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        #if DEBUG
        // MEASUREMENT ONLY (#11270, not for merge): the relay spike, when the launch environment asks for it.
        if let spike = RelaySpike.controllerIfAsked() {
            let window = UIWindow(windowScene: scene)
            window.backgroundColor = .appBackground
            window.rootViewController = spike
            window.makeKeyAndVisible()
            self.window = window
            return
        }
        #endif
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
