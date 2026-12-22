import Capacitor
import UIKit
import os

extension UIColor {
    /// The app's dark background, the Engine's #121114.
    static let appBackground = UIColor(red: 0x12 / 255, green: 0x11 / 255, blue: 0x14 / 255, alpha: 1)
}

/// The app's log. Debug builds also keep each line for the UI test (DebugDriver.swift).
enum Trace {
    private static let log = Logger(subsystem: "net.marinaraengine.app", category: "app")
    #if DEBUG
    static var lines: [String] = []
    #endif

    /// Main thread.
    static func note(_ line: String) {
        log.info("\(line, privacy: .public)")
        #if DEBUG
        lines.append(line)
        #endif
    }
}

/// The app's one screen. The connect screen runs in Capacitor's web view, the only page with Capacitor's bridge. Once
/// an Engine answers, the Engine's page opens in a second web view above it (EngineViewController), which has no
/// Capacitor in it.
final class MainViewController: UIViewController {
    /// Whether the connect screen opens the saved Engine without waiting for a tap: once, at launch.
    var autoConnect = true
    /// Why the connect screen shows: an error code of connect/strings.mjs, or nil when the user asked for it.
    var reason: String?
    /// The saved Engine's origin, in the app's own preferences.
    var saved: String? {
        get { UserDefaults.standard.string(forKey: "address") }
        set { UserDefaults.standard.set(newValue, forKey: "address") }
    }

    /// Counts the connect screens shown, so that a check still running when the user asks for a new one opens nothing.
    private(set) var connectScreens = 0

    let connect = ConnectViewController()
    private(set) var engine: EngineViewController?

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .appBackground
        connect.main = self
        add(connect)
    }

    /// Opens an Engine whose address the connect screen checked.
    func openEngine(_ origin: String) {
        saved = origin
        closeEngine()
        let engine = EngineViewController(origin: origin, main: self)
        self.engine = engine
        add(engine)
        // Out of sight and out of VoiceOver's reach while the Engine shows.
        connect.view.isHidden = true
        setNeedsStatusBarAppearanceUpdate()
    }

    /// Shows the connect screen with the reason it shows, or nil when the user asked for it (Change server).
    func showConnectScreen(reason: String?) {
        Trace.note("The connect screen shows: \(reason ?? "asked for")")
        self.reason = reason
        autoConnect = false
        connectScreens += 1
        closeEngine()
        connect.view.isHidden = false
        // A new connect screen asks HostPlugin.state what to show.
        connect.loadWebView()
        setNeedsStatusBarAppearanceUpdate()
    }

    private func add(_ child: UIViewController) {
        addChild(child)
        child.view.frame = view.bounds
        child.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(child.view)
        child.didMove(toParent: self)
    }

    private func closeEngine() {
        guard let engine else { return }
        engine.close()
        engine.willMove(toParent: nil)
        engine.view.removeFromSuperview()
        engine.removeFromParent()
        self.engine = nil
    }

    override var childForStatusBarStyle: UIViewController? { engine ?? connect }
    override var childForStatusBarHidden: UIViewController? { engine ?? connect }
}

/// Capacitor's web view with the connect screen (mobile/connect/). It registers HostPlugin, the screen's native half.
/// The SystemBars settings in capacitor.config.json give it light status bar text.
final class ConnectViewController: CAPBridgeViewController {
    weak var main: MainViewController?

    override func capacitorDidLoad() {
        guard let main else { return }
        bridge?.registerPluginInstance(HostPlugin(main: main))
    }
}
