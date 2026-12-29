import CryptoKit
import Foundation
import Network
import XCTest

/// What the iPhone and iPad checks share: the app, the system's own apps, the app's test driver (App/DebugDriver.swift,
/// debug builds only) and the stand-in sites (mobile/scripts/ios-sites.mjs). CI passes the Engine's addresses and login
/// with TEST_RUNNER_ before each name (.github/workflows/mobile-app.yml):
///   ENGINE_REMOTE    the Engine at the runner's network address, which it counts as another device (a login)
///   ENGINE_LOCAL     the same Engine at 127.0.0.1, which it counts as this computer (no login). Its port, 7860 when
///                    this is not set, gives the ports of the sites and of the driver
///   ENGINE_USER, ENGINE_PASSWORD
class QCTestCase: XCTestCase {
    struct QCError: Error, CustomStringConvertible {
        let description: String
        init(_ description: String) { self.description = description }
    }

    static let enginePort = UInt16(
        ProcessInfo.processInfo.environment["ENGINE_LOCAL"].flatMap { URL(string: $0)?.port } ?? 7860)
    static let driverPort = enginePort + 10
    static let sitePort = enginePort + 1
    static let otherServicePort = enginePort + 6
    let site = "http://127.0.0.1:\(QCTestCase.sitePort)"
    /// An Engine whose proxy wants a sign-in on another site, that site, and the third one it can lead to.
    static let gatePort = enginePort + 2
    let gate = "http://127.0.0.1:\(QCTestCase.gatePort)"
    let login = "http://localhost:\(QCTestCase.enginePort + 7)"
    let provider = "http://[::1]:\(QCTestCase.enginePort + 8)"
    let redirecting = "http://127.0.0.1:\(QCTestCase.enginePort + 3)"
    let untrusted = "https://127.0.0.1:\(QCTestCase.enginePort + 4)"
    let trusted = "https://127.0.0.1:\(QCTestCase.enginePort + 5)"

    let app = XCUIApplication()
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")

    func setting(_ name: String) throws -> String {
        guard let value = ProcessInfo.processInfo.environment[name], !value.isEmpty else {
            throw QCError("\(name) is not set (TEST_RUNNER_\(name) for xcodebuild)")
        }
        return value
    }

    override func setUp() {
        continueAfterFailure = false
        waitForRest()
        app.launchEnvironment["MARINARA_DRIVER_PORT"] = String(Self.driverPort)
        // Past the app's very first screen (scripts/first-start-terms.mjs has the same). testTheChoice answers that.
        app.launchArguments = ["-adultAt", "1", "-terms", "99"]
    }

    override func tearDown() {
        // What the app wrote to its log in this test, for the run's log.
        if let lines = try? state()["lines"] as? [String] {
            print("[mobile-qc] the app's log:\n  " + lines.joined(separator: "\n  "))
        }
    }

    // MARK: Steps

    func step(_ name: String, _ body: () throws -> Void) throws {
        print("[mobile-qc] \(name)")
        try XCTContext.runActivity(named: name) { _ in try body() }
    }

    func shot(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    /// Waits until this is so. Two minutes, because a simulator's first boot keeps GitHub's Mac so busy that a picture from
    /// Photos took over one. How fast the app is, ios-launch-times.mjs and ios-interface.mjs measure.
    func waitFor(_ what: String, timeout: TimeInterval = 120, _ test: () throws -> Bool) throws {
        let end = Date().addingTimeInterval(timeout)
        var lastError: Error?
        var tries = 0
        // Twice at least: on a busy runner one look at the screen can take longer than the whole wait.
        while Date() < end || tries < 2 {
            tries += 1
            do {
                if try test() { return }
            } catch {
                lastError = error
            }
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
        }
        print("[mobile-qc] the screen:\n\(app.debugDescription)")
        throw QCError("Timed out waiting for \(what)" + (lastError.map { " (\($0))" } ?? ""))
    }

    /// Taps something until this is so, and after `again` seconds once more while it is still there. A tap can get lost
    /// without a fault of the app's: the system can drop it while another process still draws its dialog, and WebKit makes
    /// no click of it when one of the client's notices comes in at that moment.
    func tap(
        _ target: XCUIElement, until what: String, timeout: TimeInterval = 90, again: TimeInterval = 10,
        confirmation: XCUIElement? = nil, _ done: () throws -> Bool
    ) throws {
        var tapped = Date.distantPast
        try waitFor(what, timeout: timeout) {
            if try done() { return true }
            let button: XCUIElement
            if let confirmation, confirmation.exists {
                button = confirmation
            } else if Date().timeIntervalSince(tapped) > again, target.exists {
                button = target
            } else {
                return try done()
            }
            // Looking up Save took seconds on a busy simulator. The first tap had saved the file by then.
            if tapped != .distantPast, try done() { return true }
            tapIfThere(button)
            tapped = Date()
            return try done()
        }
    }

    /// A tap that may come too late: a dialog can close between the look for its button and the tap on it, which XCTest
    /// counts as a failure. Without `continueAfterFailure` the test would end there and still count as passed.
    private func tapIfThere(_ button: XCUIElement) {
        let options = XCTExpectedFailure.Options()
        options.isStrict = false
        options.issueMatcher = { $0.compactDescription.contains("No matches found") }
        continueAfterFailure = true
        defer { continueAfterFailure = false }
        XCTExpectFailure("The button went before the tap", options: options) { button.tap() }
    }

    func pause(_ seconds: TimeInterval) {
        RunLoop.current.run(until: Date().addingTimeInterval(seconds))
    }

    // MARK: XCTest's own wait

    /// The most that XCTest waits for an app to come to rest, before and after everything it does to the app's screen.
    /// After its 60 seconds it goes on ("App animations complete notification not received, will attempt to continue").
    /// The Home Screen never says that it rests while an icon's menu shows, and once in 20 runs the app did not after its
    /// return from Safari, up to its next launch: ten waits of 60 seconds in one test. No check depends on this wait, since
    /// the tests wait for what they tap and for what comes of it by themselves. A launch does: it gets the same limit to
    /// start in, so every launch comes after a call without a number. XCTest exports the function and has no public way to
    /// the limit. Where a later Xcode lacks the function, the 60 seconds stay.
    func waitForRest(atMost seconds: Double = 60) {
        typealias SetLimit = @convention(c) (Double) -> Void
        let everywhere = UnsafeMutableRawPointer(bitPattern: -2)  // RTLD_DEFAULT, which Swift does not import
        guard let function = dlsym(everywhere, "_XCTSetApplicationStateTimeout") else { return }
        unsafeBitCast(function, to: SetLimit.self)(seconds)
    }

    /// Comes back from Safari, which a link of the app opened.
    func comeBack() {
        app.activate()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 30), "the app in front again")
        waitForRest(atMost: 10)
    }

    // MARK: HTTP to this machine

    private final class Exchange {
        var received = Data()
        var error: Error?
    }

    /// One HTTP/1.1 request to a port on this machine, over a plain TCP connection.
    func http(_ port: UInt16, _ method: String, _ path: String, json: [String: Any]? = nil) throws -> (Int, Data) {
        let body = try json.map { try JSONSerialization.data(withJSONObject: $0) } ?? Data()
        let head = "\(method) \(path) HTTP/1.1\r\nHost: 127.0.0.1:\(port)\r\nContent-Type: application/json\r\n"
            + "Content-Length: \(body.count)\r\nConnection: close\r\n\r\n"
        let connection = NWConnection(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: port)!, using: .tcp)
        let exchange = Exchange()
        let done = DispatchSemaphore(value: 0)
        func read() {
            connection.receive(minimumIncompleteLength: 1, maximumLength: 1 << 20) { data, _, complete, error in
                if let data { exchange.received.append(data) }
                if let error {
                    exchange.error = error
                    done.signal()
                } else if complete {
                    done.signal()
                } else {
                    read()
                }
            }
        }
        connection.stateUpdateHandler = { state in
            switch state {
            case .ready:
                connection.send(content: Data(head.utf8) + body, completion: .contentProcessed { error in
                    if let error {
                        exchange.error = error
                        done.signal()
                    } else {
                        read()
                    }
                })
            case let .waiting(error), let .failed(error):
                exchange.error = error
                done.signal()
            default:
                break
            }
        }
        connection.start(queue: DispatchQueue(label: "mobile-qc-http"))
        let waited = done.wait(timeout: .now() + 90)
        connection.cancel()
        if waited == .timedOut { throw QCError("No answer on port \(port) to \(method) \(path)") }
        if let error = exchange.error { throw error }
        guard let end = exchange.received.range(of: Data("\r\n\r\n".utf8)) else { throw QCError("No HTTP answer") }
        let status = String(decoding: exchange.received[..<end.lowerBound], as: UTF8.self).split(separator: " ")
        return (status.count > 1 ? Int(status[1]) ?? 0 : 0, Data(exchange.received[end.upperBound...]))
    }

    // MARK: This machine

    /// What this machine sees of the app and the simulator does not (mobile/scripts/ios-sites.mjs).
    func host(_ path: String) throws -> [String: Any] {
        let (status, data) = try http(Self.sitePort, "GET", path)
        guard status == 200 else { throw QCError("\(path) answered \(status)") }
        return try JSONSerialization.jsonObject(with: data) as? [String: Any] ?? [:]
    }

    /// Runs `away` and says how much of this machine's processor time nobody wanted meanwhile, in percent.
    func idle(during away: () throws -> Void) throws -> Double {
        let before = try host("/qc/machine")
        try away()
        let after = try host("/qc/machine")
        let part = { (name: String) in (after[name] as? Double ?? 0) - (before[name] as? Double ?? 0) }
        return 100 * part("idle") / max(part("all"), 1)
    }

    // MARK: The app's test driver

    private func driver(_ method: String, _ path: String, json: [String: Any]? = nil) throws -> [String: Any] {
        let (status, data) = try http(Self.driverPort, method, path, json: json)
        let answer = try JSONSerialization.jsonObject(with: data) as? [String: Any] ?? [:]
        if status != 200 { throw QCError(answer["error"] as? String ?? "The driver answered \(status)") }
        return answer
    }

    /// Runs a function body in the Engine's page ("engine") or the connect screen ("connect") and returns its value.
    @discardableResult
    func js(_ script: String, in target: String = "engine") throws -> Any? {
        let answer = try driver("POST", "/js", json: ["target": target, "script": script])
        if let error = answer["error"] as? String { throw QCError("The script failed: \(error)") }
        return answer["value"] is NSNull ? nil : answer["value"]
    }

    func state() throws -> [String: Any] { try driver("GET", "/state") }

    /// The app's notifications that iOS shows now: the id, title and body of each.
    func notifications() throws -> [[String: String]] {
        try driver("GET", "/notifications")["shown"] as? [[String: String]] ?? []
    }

    /// How many of the app's log lines in this launch hold a text, or are that text when `exactly`.
    func logged(_ text: String, exactly: Bool = false) throws -> Int {
        (try state()["lines"] as? [String] ?? []).filter { exactly ? $0 == text : $0.contains(text) }.count
    }

    /// Ends the process of a page ("engine" or "core"), as iOS does when memory runs short.
    func kill(_ target: String) throws { _ = try driver("POST", "/kill", json: ["target": target]) }

    func killEnginePage() throws { try kill("engine") }

    /// Makes the Engine's files fail (/core/files-fault in CoreDriver.swift), or stops that.
    func setFilesFault(_ fault: [String: Any]) throws { _ = try driver("POST", "/core/files-fault", json: fault) }

    /// Downloads an address in the Engine's web view as the app's own download, which only the check of where its
    /// answer came from can stop.
    func startDownload(_ address: String) throws { _ = try driver("POST", "/download", json: ["url": address]) }

    /// The connect screen, as Change server shows it. Waits first for the saved Engine that a launch opens, so that its
    /// check cannot open it again afterwards.
    func showConnectScreen() throws {
        try waitFor("the saved Engine or the connect screen") {
            try state()["front"] as? String == "engine" || connectScreenReady()
        }
        try markConnectPage()
        _ = try driver("POST", "/show-connect")
        try waitFor("the connect screen") { try connectScreenReady() }
    }

    func quote(_ text: String) -> String {
        String(decoding: try! JSONSerialization.data(withJSONObject: text, options: .fragmentsAllowed), as: UTF8.self)
    }

    // MARK: The connect screen and the Engine's page

    var startButton: XCUIElement { app.webViews.buttons["Start Marinara Engine"] }
    /// The small text under the start button that opens the connect box.
    var elsewhereButton: XCUIElement { app.webViews.buttons["Click here to connect to it"] }
    /// The way from the connect box to the start button.
    var backToStart: XCUIElement { app.webViews.buttons["Back to the start"] }
    var addressField: XCUIElement { app.webViews.textFields.firstMatch }

    /// Whether the connect screen is in front and waits for the person, with the start button or the connect box.
    func connectScreenReady() throws -> Bool {
        try state()["front"] as? String == "connect" && !connectView().isEmpty
    }

    /// What the connect screen shows: "start" (the button), "box", or "" while it opens the Engine chosen last.
    func connectView() throws -> String {
        try js(
            "return document.readyState === 'complete' && !window.qcBefore && document.documentElement.dataset.view || ''",
            in: "connect"
        ) as? String ?? ""
    }

    /// Marks the connect screen's page before Change server, so that connectScreenReady() waits for the new one that it
    /// loads. Until then the page from before still answers.
    func markConnectPage() throws {
        try waitFor("the connect screen's page") {
            try js("return !!document.querySelector('form') && (window.qcBefore = true)", in: "connect") as? Bool == true
        }
    }

    /// Types an address into the connect box, which this opens, and connects, as the Android check does through DevTools.
    func typeAddress(_ address: String) throws {
        try js(
            "if (document.querySelector('form').hidden) document.getElementById('open-box').click(); "
                + "const field = document.getElementById('address'); field.value = \(quote(address)); "
                + "document.querySelector('form').requestSubmit(); return true",
            in: "connect"
        )
    }

    func connectError() throws -> String {
        try js("return document.getElementById('error').textContent", in: "connect") as? String ?? ""
    }

    func connectField() throws -> String {
        try js("return document.getElementById('address').value", in: "connect") as? String ?? ""
    }

    /// Checks that nothing of the connect screen lies outside the phone's screen, and that a finger moves nothing: over its
    /// keyboard iOS moves a page however short it is. Not with scrollTo, whose effect there the page hears of too late.
    func checkNothingScrolls(_ when: String) throws {
        let point = { (down: Double) in self.app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: down)) }
        point(0.45).press(forDuration: 0.05, thenDragTo: point(0.1))
        pause(1)
        let page = try js(
            "const seen = visualViewport; return { room: document.documentElement.dataset.room, height: seen.height, "
                + "content: document.querySelector('main').scrollHeight, moved: Math.abs(seen.pageTop) + Math.abs(seen.pageLeft) }",
            in: "connect"
        ) as? [String: Any] ?? [:]
        print("[mobile-qc] \(when) the connect screen is laid out for \(page)")
        let number = { (name: String) in (page[name] as? NSNumber)?.doubleValue ?? .infinity }
        XCTAssertLessThanOrEqual(number("content"), number("height") + 0.5, "the page is longer than the screen \(when)")
        XCTAssertEqual(number("moved"), 0, accuracy: 0.5, "a finger moves the page \(when)")
    }

    /// Checks that the connect screen is as wide as the phone's screen. iOS zooms a page when a field whose text is
    /// smaller than 16 px gets the focus, and does not zoom back, so the page then scrolls sideways
    /// (connect/style.css). While the page is not zoomed, the address field is as many points wide on the screen as it
    /// is CSS pixels wide in the page. With 15 px text iOS zooms by 16/15, which adds about 22 points here.
    func checkConnectScreenFits(_ when: String) throws {
        let shown = Double(addressField.frame.width)
        let page = try js(
            "return { field: document.getElementById('address').offsetWidth, "
                + "sideways: document.documentElement.scrollWidth - visualViewport.width }",
            in: "connect"
        ) as? [String: Any] ?? [:]
        let field = try XCTUnwrap((page["field"] as? NSNumber)?.doubleValue)
        let sideways = try XCTUnwrap((page["sideways"] as? NSNumber)?.doubleValue)
        print("[mobile-qc] \(when) the address field is \(shown) points wide and \(field) CSS pixels, "
            + "and the page scrolls \(sideways) CSS pixels sideways")
        // A frame can be rounded out to whole points on both sides.
        XCTAssertEqual(shown, field, accuracy: 2, "the page is zoomed \(when)")
        XCTAssertEqual(sideways, 0, accuracy: 1, "the page scrolls sideways \(when)")
    }

    /// Taps a button of the Engine's page, or of a frame in it, and taps again only when the page saw no click: the
    /// system can drop a tap while another process's dialog goes away, and then the page never sees it. A click that
    /// reached the page and that the app ignored is not tried again. The stand-in's frames report their clicks to the
    /// page (mobile/scripts/ios-sites.mjs).
    func tapInPage(_ target: XCUIElement, _ name: String) throws {
        try waitFor("the page's \(name) button", timeout: 30) { target.isHittable }
        let clicks = "return window.qcClicks || 0"
        try js(
            "if (!window.qcCounting) { window.qcCounting = true; "
                + "document.addEventListener('click', () => { window.qcClicks = (window.qcClicks || 0) + 1 }, true) } "
                + "return true")
        let clicked = try js(clicks) as? Int ?? 0
        for attempt in 1...3 {
            target.tap()
            do {
                try waitFor("the page to see the tap on \(name)", timeout: 10) { try js(clicks) as? Int ?? 0 > clicked }
                return
            } catch where attempt < 3 {
                print("[mobile-qc] the tap on \(name) did not reach the page, so it is tried again")
            }
        }
    }

    /// Whether the Engine's page shows an address of an origin and has loaded.
    func enginePage(_ origin: String, path: String? = nil) throws -> Bool {
        guard try state()["front"] as? String == "engine" else { return false }
        let check = path.map { " && location.pathname === \(quote($0))" } ?? ""
        return try js("return location.origin === \(quote(origin))\(check) && document.readyState === 'complete'")
            as? Bool == true
    }

    /// A new install asks for its language before Home, which goes on in English here, a click for each time this is asked.
    func engineHomeLoaded(_ origin: String) throws -> Bool {
        try enginePage(origin)
            && js(
                "const screen = document.querySelector('[data-component=\"FirstStartLanguage\"]'); "
                    + "const english = screen?.querySelector('input[value=\"en\"]'); "
                    + "(english?.checked ? screen.querySelector('button') : english)?.click(); "
                    + "return !!document.querySelector('[aria-label=\"Home\"]') && "
                    + "(document.getElementById('root')?.innerText.trim().length ?? 0) > 20"
            ) as? Bool == true
    }

    /// The app's name in the page's User-Agent, by which the Engine's client knows it (packages/client/src/lib/phone-app.ts).
    func checkUserAgent() throws {
        let agent = try js("return navigator.userAgent") as? String ?? ""
        print("[mobile-qc] the page's User-Agent: \(agent)")
        XCTAssertTrue(agent.hasSuffix(" MarinaraEngineApp"), agent)
    }

    // MARK: The Engine on this phone

    /// Something of the page by its whole label, of whatever kind: a button that is on or off is a switch to iOS, and one
    /// that opens a menu is no button.
    func named(_ label: String) -> XCUIElement {
        app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    /// The first start's language screen, passed on the screen itself: the simulator is in English, which it suggests.
    func passLanguageScreen() {
        let goOn = app.webViews.buttons["Continue"]
        XCTAssertTrue(goOn.waitForExistence(timeout: 180), "the language screen of a first start")
        goOn.tap()
    }

    /// The first start shows the client's tutorial over Home, and then a question to answer.
    func skipTutorial() {
        let skip = app.webViews.buttons["Skip Tutorial"]
        XCTAssertTrue(skip.waitForExistence(timeout: 30), "the tutorial of a first start")
        skip.tap()
        let no = app.webViews.buttons["No"]
        XCTAssertTrue(no.waitForExistence(timeout: 30), "the question after the tutorial")
        no.tap()
        // On a holiday, the seasonal greeting opens next, once, and covers Home.
        let keep = app.webViews.buttons["Keep it"]
        if keep.waitForExistence(timeout: 10) { keep.tap() }
    }

    func waitForPhoneHome() throws {
        try waitFor("the Home of this phone's Engine", timeout: 180) { try engineHomeLoaded("marinara-ui://app") }
    }

    func relaunch() {
        waitForRest()
        app.terminate()
        app.launch()
    }

    /// Relaunches the app and waits for the saved Engine to open. The app gives its address 8 seconds to answer, which a
    /// machine that stands still for a moment uses up. Then the screen says so and offers Try again, which this taps once.
    /// The same words a second time fail, and so does every other message.
    func relaunchToEngine(_ what: String, timeout: TimeInterval = 120, _ opened: () throws -> Bool) throws {
        relaunch()
        let late = "The Engine did not answer in time. Check the address and that this phone is on the same network."
        for attempt in 1...2 {
            var said = ""
            try waitFor("\(what) after a relaunch", timeout: timeout) {
                if try opened() { return true }
                said = try connectError()
                return !said.isEmpty
            }
            if said.isEmpty { return }
            guard attempt == 1, said == late else { throw QCError("After a relaunch the app did not open \(what), and says: \(said)") }
            print("[mobile-qc] the Engine did not answer in time after a relaunch, so the test taps Try again, once")
            app.webViews.buttons["Try again"].tap()
            try waitFor("the screen to try again", timeout: 15) { try connectError().isEmpty }
        }
    }

    /// The safe-area insets the page gets through env(safe-area-inset-*), in CSS pixels.
    func pageInsets() throws -> [String: Double] {
        let value = try js(
            "const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;visibility:hidden;"
                + "padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) "
                + "env(safe-area-inset-left)'; document.body.append(probe); const style = getComputedStyle(probe); "
                + "const insets = { top: parseFloat(style.paddingTop), right: parseFloat(style.paddingRight), "
                + "bottom: parseFloat(style.paddingBottom), left: parseFloat(style.paddingLeft), "
                + "width: innerWidth, height: innerHeight }; probe.remove(); return insets"
        )
        return (value as? [String: Any] ?? [:]).compactMapValues { ($0 as? NSNumber)?.doubleValue }
    }

    // MARK: The client

    /// Clicks the client's controls one after another, each by how its name begins (interface-cases.mjs, clickThrough).
    func click(_ names: String...) throws {
        for name in names {
            try waitFor("the client's button \(name)", timeout: 30) { try clickOne(name) }
        }
    }

    /// Loads the interface again, which then shows what the test made behind its back.
    func reload() throws {
        try js("window.qcOld = true; setTimeout(() => location.reload()); return true")
        try waitFor("the page to go") { try js("return !window.qcOld") as? Bool == true }
        try waitForInterface()
    }

    /// The client covers a chat with a note and then with its help, each once, until a tap closes it: on a phone a tap on
    /// the help's own button, and on an iPad one anywhere. On a holiday, a seasonal greeting opens too ("Keep it").
    func uncover() throws {
        _ = try clickOne("Got it") || clickOne("Keep it") || clickOne("Tap a section you want")
        try js("document.querySelector('[data-chat-help-overlay]')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return true")
    }

    func waitForInterface() throws {
        try waitFor("the interface", timeout: 90) {
            try uncover()
            return try js("return Boolean(document.querySelector('[aria-label=\"Home\"]'))") as? Bool == true
        }
        pause(2)
    }

    /// Opens one of the client's panels, which a launch may open again by itself: its button in the menu then closes it.
    func openPanel(_ name: String) throws {
        let place = name == "Chats" ? "[aria-label='Close chats']" : "[data-component=RightPanel][aria-label='\(name)']"
        let there = "return Boolean([...document.querySelectorAll(\(quote(place)))].some((one) => one.checkVisibility()))"
        try waitFor("the client's panel \(name)") {
            if try js(there) as? Bool == true { return true }
            // The iPad's bar has a button for each panel, and the iPhone's has them in its menu.
            if try js("return innerWidth < 768") as? Bool == true {
                _ = try clickOne("More")
                pause(0.5)
            }
            _ = try clickOne(name)
            pause(1)
            return try js(there) as? Bool == true
        }
    }

    func clickOne(_ name: String) throws -> Bool {
        try js("""
            const found = [...document.querySelectorAll("button, [role=button], [role=menuitem], [role=tab], a")].find((one) =>
              one.checkVisibility() && (one.getAttribute("aria-label") || one.innerText.trimStart() || one.title).startsWith(\(quote(name))));
            found?.click();
            return Boolean(found);
            """) as? Bool == true
    }

    @discardableResult
    func make(_ path: String, _ body: [String: Any]) throws -> String {
        try XCTUnwrap((api("POST", path, body) as? [String: Any])?["id"] as? String)
    }

    /// A request of the page's own to the Engine.
    @discardableResult
    func api(_ method: String, _ path: String, _ body: [String: Any]? = nil) throws -> Any? {
        let sent = try body.map { String(decoding: try JSONSerialization.data(withJSONObject: $0), as: UTF8.self) }
        return try js("""
            const answer = await fetch(\(quote(path)), { method: \(quote(method)), body: \(sent.map(quote) ?? "undefined"),
              headers: { "x-marinara-csrf": "1"\(sent == nil ? "" : ", \"content-type\": \"application/json\"") } });
            const text = await answer.text();
            if (!answer.ok) throw new Error(answer.status + " " + text);
            return text ? JSON.parse(text) : null;
            """)
    }

    /// Opens the client's settings at the app's own switch for finished replies (interface-cases.mjs, openReplySwitch).
    func openReplySwitch() throws {
        try openPanel("Settings")
        try click("General")
        try waitFor("the switch for finished replies") {
            try js("""
                const one = document.querySelector("#settings-control-mobile-generation-notifications [role=switch]");
                if (!one?.checkVisibility()) return void document.querySelector("#settings-topic-notifications")?.click();
                one.scrollIntoView({ block: "center" });
                return true;
                """) as? Bool == true
        }
        pause(1)
    }

    func tapReplySwitch() throws {
        try js("document.querySelector('#settings-control-mobile-generation-notifications [role=switch]').click(); return true")
    }

    /// What that switch and the app say: "off default" before iOS has asked. `notice` is a text of the client's to wait for.
    func replySwitch(after notice: String? = nil) throws -> String {
        if let notice {
            try waitFor("the client to say \"\(notice)\"", timeout: 30) {
                try js("""
                    return [...document.querySelectorAll("[data-sonner-toast]")].some((one) => one.innerText.includes(\(quote(notice))));
                    """) as? Bool == true
            }
        }
        return try js("""
            const one = document.querySelector("#settings-control-mobile-generation-notifications [role=switch]");
            return (one.getAttribute("aria-checked") === "true" ? "on " : "off ") + MarinaraAndroid.getNotificationPermission();
            """) as? String ?? ""
    }

    // MARK: System prompts

    /// Waits for the system's permission prompt, checks that it gives the app's reason, and allows. Taps again when the
    /// prompt stays: the system can drop a tap while the prompt is still coming up.
    func allowPrompt(reason: String) throws {
        let first = springboard.alerts.firstMatch
        try waitFor("the system's prompt") { first.exists }
        // By its own title from here on, because another prompt can follow it.
        let alert = springboard.alerts.matching(NSPredicate(format: "label == %@", first.label)).firstMatch
        let text = ([alert.label] + alert.staticTexts.allElementsBoundByIndex.map(\.label)).joined(separator: " | ")
        print("[mobile-qc] the system asks: \(text)")
        XCTAssertTrue(text.contains(reason), "The prompt gives the app's reason: \(text)")
        let allow = ["Allow", "OK", "Allow Access", "Allow Full Access", "Allow While Using App"]
            .map { alert.buttons.matching(NSPredicate(format: "label == %@", $0)).firstMatch }.first { $0.exists }
        guard let allow else { throw QCError("The prompt has no Allow button: \(alert.debugDescription)") }
        for _ in 1...3 where alert.exists {
            allow.tap()
            do {
                return try waitFor("the prompt to close", timeout: 10) { !alert.exists }
            } catch {
                print("[mobile-qc] the prompt was still there after a tap on Allow")
            }
        }
        XCTAssertFalse(alert.exists, "The prompt closes when it is allowed")
    }

    static func sha256(_ data: Data) -> String {
        SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }
}
