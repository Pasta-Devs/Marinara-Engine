import UIKit

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    /// The Home Screen quick action in Info.plist (UIApplicationShortcutItems).
    static let changeServer = "net.marinaraengine.app.change-server"

    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let main = MainViewController()
        // Change server, picked while the app was not running: the connect screen waits for a tap.
        if connectionOptions.shortcutItem?.type == Self.changeServer {
            main.opensLast = false
            main.change = main.choseThisPhone
        }
        let window = UIWindow(windowScene: scene)
        window.backgroundColor = .appBackground
        window.rootViewController = main
        window.makeKeyAndVisible()
        self.window = window
        #if DEBUG
        DebugDriver.startIfAsked(main: main)
        #endif
    }

    // The Engine on this phone finishes what it has in hand while the app is off the screen (BackgroundWork).

    func sceneWillResignActive(_ scene: UIScene) {
        if #available(iOS 17.4, *) { backgroundWork?.willLeave() }
    }

    func sceneDidEnterBackground(_ scene: UIScene) {
        if #available(iOS 17.4, *) { backgroundWork?.left() }
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        if #available(iOS 17.4, *) { backgroundWork?.cameBack() }
    }

    private var backgroundWork: BackgroundWork? { (window?.rootViewController as? MainViewController)?.backgroundWork }

    /// iOS takes the window away when the person closes the app, and may do so in the background and make another one later.
    /// The core on this phone writes its saves and stops: the next one's files are the same.
    func sceneDidDisconnect(_ scene: UIScene) {
        (window?.rootViewController as? MainViewController)?.stopPhone()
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
