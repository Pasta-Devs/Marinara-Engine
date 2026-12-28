import Capacitor
import EngineCore
import UIKit
import WebKit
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
/// an Engine answers, the Engine's page opens in a second web view (EngineViewController), which has no Capacitor in it.
/// The Engine on this phone (LocalEngine in EngineCore) shows the same way, with the page its core runs in below both.
/// Which of the two opens, and when, follows the Android app's rules (HostPlugin.java).
final class MainViewController: UIViewController {
    /// Why the Engine on this phone does not run: an error code of connect/strings.mjs, and what the core said.
    struct PhoneFailure {
        let code: String
        var detail: String?
    }

    /// The version of the terms of use that a person has to accept on the app's very first screen (first-start.mjs) before
    /// any Engine opens. TERMS_OF_USE_VERSION in packages/shared says where else it stands.
    static let termsVersion = 1
    /// The person said there once that they are 18 or older.
    var isAdult: Bool { UserDefaults.standard.object(forKey: "adultAt") != nil }
    var passedFirstScreen: Bool { isAdult && UserDefaults.standard.integer(forKey: "terms") >= Self.termsVersion }

    /// Whether the connect screen opens the Engine chosen last without waiting for a tap: once, at launch, unless WebKit
    /// refused the interface's rule since an Engine last opened.
    lazy var opensLast = !ruleRefused
    /// Why the connect screen shows: an error code of connect/strings.mjs, or nil when the user asked for it.
    var reason: String?
    /// Whether the person asked for another Engine while the one on this phone was theirs, or cancelled a sign-in: the
    /// screen opens its connect box.
    var change = false
    /// Why the Engine on this phone does not run.
    var phoneFailure: PhoneFailure?
    /// The saved Engine's origin, in the app's own preferences.
    var saved: String? {
        get { UserDefaults.standard.string(forKey: "address") }
        set { UserDefaults.standard.set(newValue, forKey: "address") }
    }
    /// Whether the Engine chosen last, which had answered, is the one on this phone. The address stays beside it.
    var choseThisPhone: Bool {
        get { UserDefaults.standard.bool(forKey: "phone") }
        set {
            UserDefaults.standard.set(newValue, forKey: "phone")
            ruleRefused = false
        }
    }
    /// Whether WebKit refused the rule that keeps the interface's frames from the core, which it may do each time: the next
    /// launch waits for a tap then.
    private var ruleRefused: Bool {
        get { UserDefaults.standard.bool(forKey: "ruleRefused") }
        set { UserDefaults.standard.set(newValue, forKey: "ruleRefused") }
    }

    /// Counts what the person picked, a new connect screen included, so that an address that is still being checked then
    /// opens nothing.
    private(set) var picks = 0

    /// What the launch begins for the saved address, until something is picked: its check, and the web view for the Engine
    /// there, which loads nothing yet. iOS takes about as long to start that view's process as the check takes.
    private var begun: (engine: EngineViewController, check: Task<Address.Check, Never>)?

    let connect = ConnectViewController()
    private(set) var engine: EngineViewController?
    /// The Engine that gave way to the connect screen, below the screen, until its page has left.
    private var leaving: EngineViewController?
    /// The core's web view, while the core's page is open.
    private(set) var core: WKWebView?
    /// The Engine on this phone (`phone`), while it runs, also behind the connect screen.
    private var running: Any?
    /// The connect screen's call that waits for the Engine on this phone, with the interface that loads behind the screen
    /// meanwhile, and how often the core's page had started again when it began to.
    private var starting: (done: (PhoneFailure?) -> Void, interface: EngineViewController, restarts: Int)?

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .appBackground
        connect.main = self
        openSaved()
        add(connect)
    }

    /// Opens the Engine chosen last as soon as its address passes the check, without waiting for the connect screen's page
    /// to load and ask for it. Once that page has asked what to show, it is the one that asks to open the Engine, and gets
    /// this check's answer: when the address failed, the page shows why.
    private func openSaved() {
        guard passedFirstScreen, opensLast, !choseThisPhone, let origin = Address.origin(ofTyped: saved ?? "") else { return }
        let check = Task { await Address.check(origin) }
        begun = (EngineViewController(origin: origin, main: self), check)
        Task { [weak self] in
            let answer = await check.value
            guard let self, opensLast, let begun, answer.error == nil else { return }
            openEngine(answer.origin, in: begun.engine)
        }
    }

    /// Checks an address for the connect screen, and opens the Engine there when it answers and nothing else was picked
    /// meanwhile.
    func open(_ origin: String) async -> Address.Check {
        let begun = begun?.engine.origin == origin ? begun : nil
        let pick = self.pick()
        let answer = if let begun { await begun.check.value } else { await Address.check(origin) }
        if answer.error == nil, picks == pick { openEngine(answer.origin, in: begun?.engine) }
        return answer
    }

    /// The person picked something: a start of the Engine on this phone goes on, and the connect screen no longer waits
    /// for it.
    @discardableResult
    func pick() -> Int {
        picks += 1
        begun = nil
        leaveStart(nil)
        return picks
    }

    /// Opens an Engine whose address passed the check, in the web view that the launch made when that is for this address.
    /// The Engine on this phone writes its saves and stops.
    private func openEngine(_ origin: String, in made: EngineViewController?) {
        saved = origin
        choseThisPhone = false
        opensLast = false
        begun = nil
        closeLeaving()
        closeEngine()
        stopPhone()
        let engine = if let made, made.origin == origin { made } else { EngineViewController(origin: origin, main: self) }
        add(engine)
        show(engine)
    }

    // MARK: The Engine on this phone

    @available(iOS 17.4, *)
    private(set) var phone: LocalEngine? {
        get { running as? LocalEngine }
        set { running = newValue }
    }
    /// What lets it finish a reply while the app is off the screen.
    private(set) lazy var backgroundWork = BackgroundWork(main: self)

    /// Starts the Engine on this phone, and shows its interface in place of the connect screen once it is ready. `done`
    /// hears nil then, or why it did not start. One that still runs from before (Change server leaves it running) is used
    /// again. A second call while the first waits is the person's Try again after a long wait, and starts it anew.
    ///
    /// In a release build this is the one way to the core, and HostPlugin.startOnPhone is all that calls it.
    @available(iOS 17.4, *)
    func startOnPhone(_ done: @escaping (PhoneFailure?) -> Void) {
        let anew = starting != nil
        pick()
        if leaving?.isOnThisPhone == true { closeLeaving() }
        if anew { stopPhone() }
        if phone == nil {
            guard let files = EngineFiles.app,
                  let made = LocalEngine(files: files, plugins: [DeviceFilesPlugin.app, HostHttpPlugin.app], note: Trace.note)
            else { return done(PhoneFailure(code: "start_failed", detail: "The app does not hold the whole Engine")) }
            start(made)
        }
        guard let phone else { return }
        // On Android the interface would wait: there the two pages share a thread.
        let interface = EngineViewController(phone: phone, main: self)
        starting = (done, interface, phone.restarts)
        add(interface, below: connect.view)
        interface.view.accessibilityElementsHidden = true
    }

    /// Loads the core's page below everything else, and hears how that goes.
    @available(iOS 17.4, *)
    private func start(_ phone: LocalEngine) {
        self.phone = phone
        phone.onState = { [weak self, weak phone] state, reason in
            guard let self, let phone, phone === self.phone else { return }
            if state == "ready" { openOnPhone() } else { phoneStopped(PhoneFailure(code: "stopped", detail: reason)) }
        }
        phone.onGuarded = { [weak self] in self?.openOnPhone() }
        phone.onStopped = { [weak self, weak phone] reason in
            guard let self, let phone, phone === self.phone else { return }
            if reason == "load_failed" { ruleRefused = true }
            phoneStopped(PhoneFailure(code: reason == "crashed" ? reason : "stopped"))
        }
        holdCore(phone.coreView)
        phone.start()
    }

    /// The core is ready, or the interface's frames are kept from it: shows the interface once both are so, when the connect
    /// screen still waits for it. The choice is saved only then: a rule that WebKit refuses stops the Engine (onStopped).
    @available(iOS 17.4, *)
    private func openOnPhone() {
        guard let phone, phone.state.name == "ready", phone.isGuarded, let (done, interface, restarts) = starting else { return }
        starting = nil
        // What the interface had asked of a page of the core that ended meanwhile has failed.
        if restarts != phone.restarts { interface.load() }
        choseThisPhone = true
        // The address field may have the keyboard, which would stay over the interface.
        view.endEditing(true)
        interface.view.accessibilityElementsHidden = false
        show(interface)
        done(nil)
    }

    /// The core cannot start, or go on. The connect screen says so: the one that waits for it, or a new one in the place
    /// of the interface.
    @available(iOS 17.4, *)
    private func phoneStopped(_ failure: PhoneFailure) {
        Trace.note("The Engine on this phone stopped: \(failure.code)")
        let shows = engine?.isOnThisPhone == true
        stopPhone()
        let code = starting != nil && failure.code == "stopped" ? "start_failed" : failure.code
        leaveStart(PhoneFailure(code: Self.orFull(code), detail: failure.detail))
        if shows { showConnectScreen(reason: failure.code, detail: failure.detail) }
    }

    /// The connect screen no longer waits for the Engine on this phone, and hears why when that did not start.
    private func leaveStart(_ failure: PhoneFailure?) {
        guard let (done, interface, _) = starting else { return }
        starting = nil
        remove(interface)
        done(failure)
    }

    /// The code to tell the person, when the storage had no room for what the core wrote last.
    private static func orFull(_ code: String) -> String {
        code != "crashed" && DeviceFilesPlugin.app.isFull ? "storage_full" : code
    }

    /// The Engine on this phone, if it runs, writes its saves and stops.
    func stopPhone() {
        guard #available(iOS 17.4, *), let phone else { return }
        self.phone = nil
        // In the window until its last changes are written, also when this phone's Engine opens again meanwhile.
        core = nil
        phone.close { phone.coreView.removeFromSuperview() }
    }

    #if DEBUG
    /// For the checks' driver: starts an Engine on this phone that it made, and shows the interface at once. What the
    /// person chose last stays as it is.
    @available(iOS 17.4, *)
    func openThisPhone(_ phone: LocalEngine) {
        pick()
        closeLeaving()
        closeEngine()
        stopPhone()
        view.endEditing(true)
        start(phone)
        let interface = EngineViewController(phone: phone, main: self)
        add(interface)
        show(interface)
    }
    #endif

    /// Puts the core's page in the window, below the interface, in the place of one before it. WebKit freezes the timers
    /// of a page that is in no window. Nobody sees it, touches it or hears it from VoiceOver.
    func holdCore(_ core: WKWebView) {
        self.core?.removeFromSuperview()
        core.frame = view.bounds
        core.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        core.isUserInteractionEnabled = false
        core.accessibilityElementsHidden = true
        // Only while one scroll view takes it does a tap on the status bar scroll the interface to its top.
        core.scrollView.scrollsToTop = false
        view.insertSubview(core, at: 0)
        self.core = core
    }

    // MARK: What shows

    /// Shows the connect screen with the reason it shows, or nil when the user asked for it (Change server), which leaves
    /// the Engine on this phone running. While that one shows, any reason is that it stopped, and `detail` is what it
    /// said.
    func showConnectScreen(reason: String?, detail: String? = nil) {
        Trace.note("The connect screen shows: \(reason ?? "asked for")")
        let onPhone = starting != nil || engine?.isOnThisPhone == true
        self.reason = onPhone ? nil : reason
        change = reason == nil && (choseThisPhone || engine?.isOnThisPhone == true || engine?.signingIn == true)
        phoneFailure = nil
        if onPhone, let reason {
            phoneFailure = PhoneFailure(code: Self.orFull(reason == "crashed" ? reason : "stopped"), detail: detail)
        }
        opensLast = false
        pick()
        connect.view.isHidden = false
        if reason == "crashed" {
            closeEngine()
            // iOS ends a page when memory runs short: the core gives its own back until the person tries again.
            stopPhone()
        } else {
            leaveEngine()
        }
        // A new connect screen asks HostPlugin.state what to show.
        connect.loadWebView()
        setNeedsStatusBarAppearanceUpdate()
    }

    private func show(_ engine: EngineViewController) {
        self.engine = engine
        // Out of sight and out of VoiceOver's reach while the Engine shows, and without the camera: the box's scanner may
        // be open when an Engine that was slow to start is ready.
        connect.view.isHidden = true
        connect.webView?.setCameraCaptureState(.none)
        setNeedsStatusBarAppearanceUpdate()
    }

    private func add(_ child: UIViewController, below other: UIView? = nil) {
        addChild(child)
        child.view.frame = view.bounds
        child.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        if let other { view.insertSubview(child.view, belowSubview: other) } else { view.addSubview(child.view) }
        child.didMove(toParent: self)
    }

    private func remove(_ engine: EngineViewController) {
        engine.close()
        engine.willMove(toParent: nil)
        engine.view.removeFromSuperview()
        engine.removeFromParent()
    }

    private func closeEngine() {
        if let engine { remove(engine) }
        engine = nil
    }

    /// The Engine gives way to the connect screen: its page leaves below the screen.
    private func leaveEngine() {
        guard let engine else { return }
        closeLeaving()
        self.engine = nil
        leaving = engine
        view.insertSubview(engine.view, belowSubview: connect.view)
        engine.view.accessibilityElementsHidden = true
        view.endEditing(true)
        engine.leave { [weak self, weak engine] in
            if let self, let engine, leaving === engine { closeLeaving() }
        }
    }

    /// Before another Engine opens: two views of this phone's own would share its scheme. The check of an address does not
    /// cut the page's last second short, nor does a start of this phone's Engine when the page is another device's.
    private func closeLeaving() {
        if let leaving { remove(leaving) }
        leaving = nil
    }

    override var childForStatusBarStyle: UIViewController? { engine ?? connect }
    override var childForStatusBarHidden: UIViewController? { engine ?? connect }
}

/// Capacitor's web view with the connect screen (mobile/connect/). It registers HostPlugin, the screen's native half.
/// The SystemBars settings in capacitor.config.json give it light status bar text.
final class ConnectViewController: CAPBridgeViewController {
    weak var main: MainViewController?

    /// Capacitor would give its page the keyboard's focus at each launch, and iOS then takes a tenth of a second or more to
    /// get the keyboard ready before anything opens. HostPlugin.state gives the focus to a screen that waits for a person.
    override func instanceDescriptor() -> InstanceDescriptor {
        let descriptor = super.instanceDescriptor()
        descriptor.hasInitialFocus = false
        return descriptor
    }

    override func capacitorDidLoad() {
        guard let main else { return }
        bridge?.registerPluginInstance(HostPlugin(main: main))
    }
}
