import Foundation
import XCTest

/// The choice between the Engine on this phone and one on another device, made on the screen as a person makes it, which
/// mobile/scripts/emulator-this-phone.mjs checks on Android. The workflow runs the numbered tests on a debug build that
/// was never opened, where each goes on from the one before, and then testTheReleaseBuild on a release build that was
/// never opened and has no driver to ask. The lines that start with [this-phone] go into the step's summary.
final class ThisPhoneTests: QCTestCase {
    private let folder = "From the couch"
    private let started = "The Engine on this phone starts"

    private var phoneButton: XCUIElement { app.webViews.buttons["Use Marinara Engine on this phone"] }
    private var connectButton: XCUIElement { app.webViews.buttons["Connect"] }
    private var home: XCUIElement { named("Home") }

    /// Something of the page by its whole label, of whatever kind: a button that is on or off is a switch to iOS, and one
    /// that opens a menu is no button.
    private func named(_ label: String) -> XCUIElement {
        app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    private func report(_ line: String) { print("[this-phone] \(line)") }

    func test1ThisPhone() throws {
        app.launch()

        try step("a fresh install offers this phone first, and an Engine on another device second") {
            try waitForChoices("1-choices")
            XCTAssertLessThan(phoneButton.frame.minY, connectButton.frame.minY, "this phone comes first")
            XCTAssertFalse(app.keyboards.firstMatch.exists, "no keyboard over the choices")
            XCTAssertEqual(try connectField(), "")
            XCTAssertEqual(try process("core"), 0, "nothing starts the core before the choice")
            XCTAssertEqual(try logged(started), 0)
        }

        try step("a tap on this phone's button leads to the Home of the phone's Engine") {
            report("from the tap to Home on the first start: \(try tapToHome()) ms")
            let bridge = try js("return [window.Capacitor, window.webkit?.messageHandlers?.bridge].map(String).join()")
            XCTAssertEqual(bridge as? String, "undefined,undefined", "the interface cannot call the app's plugins")
            skipTutorial()
            shot("this-phone-2-home")
        }

        try step("what the app and its two pages hold at Home") {
            pause(3)
            let pids = try ["app", "core", "interface"].map { (name: $0, pid: try process($0)) }
            let query = pids.map { "pid=\($0.pid)" }.joined(separator: "&")
            let sizes = try host("/qc/footprint?\(query)")["mib"] as? [Double] ?? []
            XCTAssertEqual(sizes.count, 3, "macOS says what each of the three holds")
            let each = zip(pids, sizes).map { "\($0.name) \($1)" }.joined(separator: ", ")
            report("memory at Home, MiB: \(each), together \(sizes.reduce(0, +).rounded())")
        }

        try step("a new folder is still there after a relaunch, which opens this phone's Engine without the screen") {
            try makeFolder()
            leaveAndOpen()
            let drawn = try homeDrawn()
            let launched = try XCTUnwrap(state()["launchedAt"] as? Double)
            report("from the app's start to Home on a later launch: \(Int(drawn - launched)) ms")
            XCTAssertEqual(try logged("The connect screen shows"), 0)
            try waitForFolder()
            shot("this-phone-3-relaunched")
        }
    }

    func test2AnotherDeviceAndBack() throws {
        let engine = try setting("ENGINE_LOCAL")
        app.launch()
        _ = try homeDrawn()

        try step("Change server shows both choices, and an Engine on another device opens from its address") {
            try changeServer()
            try waitForChoices("4-change-server")
            XCTAssertEqual(try connectField(), "", "no address is saved yet")
            let field = app.webViews.textFields.firstMatch
            field.tap()
            field.typeText(String(engine.dropFirst("http://".count)) + "\n")
            try waitFor("the other Engine's Home", timeout: 180) { try engineHomeLoaded(engine) }
            try waitFor("the core on this phone to stop", timeout: 20) { try process("core") == 0 }
            relaunch()
            try waitFor("the other Engine's Home after a relaunch", timeout: 120) { try engineHomeLoaded(engine) }
            XCTAssertEqual(try logged(started), 0, "the Engine chosen last opens, and only that one")
        }

        try step("Change server and this phone's button lead back to its Engine, with its data") {
            try showConnectScreen()
            XCTAssertTrue(phoneButton.exists && connectButton.exists)
            XCTAssertEqual(try connectField(), engine, "the address stays saved")
            report("from the tap to Home with the core stopped, on the same files: \(try tapToHome()) ms")
            try waitForFolder()
            try showConnectScreen()
            report("from the tap to Home with the core still running: \(try tapToHome()) ms")
            XCTAssertEqual(try logged(started), 1, "Change server leaves the core running")
        }
    }

    func test3EndsAndFailures() throws {
        app.launch()
        _ = try homeDrawn()

        try step("when iOS ends the core's page three times in a row, the screen says so and waits for a tap") {
            for ends in 1...3 {
                try waitFor("the core to be ready") { try coreSays("is ready") }
                try kill("core")
                if ends < 3 { try waitFor("the core to start again") { try logged("(\(ends) in two minutes)") == 1 } }
            }
            try waitFor("the reason") { try phoneError().contains("three times in a row") }
            XCTAssertEqual(try process("core"), 0, "the core gave its memory back")
            shot("this-phone-5-crashed")
        }

        try step("a start that fails says why, and Try again starts it with its data") {
            let retry = app.webViews.buttons["Try again"]
            try setFilesFault(["open": "EIO"])
            retry.tap()
            try waitFor("the reason") { try phoneError().contains("could not start") }
            shot("this-phone-6-start-failed")
            try setFilesFault(["open": "ENOSPC"])
            retry.tap()
            try waitFor("the full storage as the reason") { try phoneError().contains("storage is full") }
            try setFilesFault([:])
            retry.tap()
            _ = try homeDrawn()
            try waitForFolder()
        }

        try step("a phone whose iOS is too old gets the reason and the address form") {
            app.launchEnvironment["MARINARA_DRIVER_OLD_SYSTEM"] = "1"
            relaunch()
            try waitForChoices("7-old-system")
            XCTAssertFalse(phoneButton.isEnabled, "this phone cannot be chosen")
            let text = try js("return document.getElementById('phone-text').textContent", in: "connect") as? String ?? ""
            print("[mobile-qc] the screen says: \(text)")
            XCTAssertTrue(text.contains("once iOS is version 17.4 or newer"), text)
            XCTAssertEqual(try logged(started), 0, "though this phone was chosen last")
        }
    }

    /// The release build, seen through the screen alone. setUp() asks for the driver as for a debug build.
    func testTheReleaseBuild() throws {
        app.launch()

        try step("the release build offers both choices, listens on no port and has not started the core") {
            try waitForChoices("release-1-choices")
            pause(3)
            XCTAssertThrowsError(try http(Self.driverPort, "GET", "/state"), "something listens on the driver's port")
            XCTAssertEqual(try host("/qc/app")["engineFolder"] as? Bool, false, "the core made its folder before the choice")
        }

        try step("a tap on this phone's button leads to the Home of the phone's Engine") {
            let tapped = Date()
            phoneButton.tap()
            try waitForHome()
            report("the release build, from the tap to Home on the first start, about: "
                + "\(Int(Date().timeIntervalSince(tapped) * 1000)) ms")
            skipTutorial()
            shot("this-phone-release-2-home")
            XCTAssertEqual(try host("/qc/app")["engineFolder"] as? Bool, true, "the core's folder is where the check looks")
            XCTAssertThrowsError(try http(Self.driverPort, "GET", "/state"), "something listens on the driver's port")
        }

        try step("a new folder is still there after a relaunch, which opens this phone's Engine without the screen") {
            try makeFolder()
            leaveAndOpen()
            try waitForHome()
            XCTAssertFalse(phoneButton.exists)
            try waitForFolder()
            shot("this-phone-release-3-relaunched")
        }
    }

    // MARK: The screen

    /// Closes the app as a person does, from the Home Screen's side, and opens it again: the core writes its last changes
    /// when the app leaves the screen.
    private func leaveAndOpen() {
        XCUIDevice.shared.press(.home)
        pause(2)
        relaunch()
    }

    private func waitForChoices(_ name: String) throws {
        try waitFor("both choices", timeout: 120) { phoneButton.exists && connectButton.exists }
        shot("this-phone-\(name)")
    }

    private func waitForHome() throws {
        // Finer than waitFor looks: this is timed. Each look takes the app some time as well.
        let end = Date().addingTimeInterval(180)
        while !home.exists {
            guard Date() < end else { throw QCError("Timed out waiting for Home:\n\(app.debugDescription)") }
            pause(0.2)
        }
    }

    /// The first start shows the client's tutorial over Home.
    private func skipTutorial() {
        let skip = app.webViews.buttons["Skip Tutorial"]
        XCTAssertTrue(skip.waitForExistence(timeout: 30), "the tutorial of a first start")
        skip.tap()
    }

    /// Makes a folder for characters, as something small that the phone's Engine keeps.
    private func makeFolder() throws {
        try openCharacters()
        app.webViews.buttons["New Folder"].firstMatch.tap()
        let name = app.webViews.textFields
            .matching(NSPredicate(format: "placeholderValue == %@ OR label == %@", "Folder name", "Folder name")).firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 15), "the new folder's name")
        name.tap()
        name.typeText(folder + "\n")
        XCTAssertTrue(shownFolder.waitForExistence(timeout: 30), "the new folder")
    }

    private var shownFolder: XCUIElement {
        app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", folder)).firstMatch
    }

    /// The client opens the panel that was open last by itself.
    private func waitForFolder() throws {
        if shownFolder.waitForExistence(timeout: 20) { return }
        try openCharacters()
        XCTAssertTrue(shownFolder.waitForExistence(timeout: 30), "the folder made before")
    }

    private func openCharacters() throws {
        let more = named("More")
        try waitFor("the client's menu", timeout: 30) { more.isHittable }
        more.tap()
        let characters = named("Characters")
        XCTAssertTrue(characters.waitForExistence(timeout: 15), "the menu's Characters")
        characters.tap()
    }

    // MARK: Through the driver

    /// Taps this phone's button and answers how long after the page got the tap its Home was drawn, in ms.
    private func tapToHome() throws -> Int {
        try js(
            "document.querySelector('#phone button').addEventListener('click', "
                + "() => { window.qcTapped = Date.now() }, { capture: true, once: true }); return true",
            in: "connect")
        phoneButton.tap()
        let drawn = try homeDrawn()
        return Int(drawn - (try XCTUnwrap(js("return window.qcTapped", in: "connect") as? Double)))
    }

    /// When the Home of this phone's Engine shows, by the page's clock, as homeWatch in interface-cases.mjs knows it.
    private func homeDrawn() throws -> Double {
        let end = Date().addingTimeInterval(180)
        let look = "const root = document.getElementById('root'); return document.querySelector('[aria-label=\"Home\"]') "
            + "&& root && root.innerText.trim().length > 20 ? Date.now() : 0"
        while Date() < end {
            if try state()["engineURL"] as? String == "marinara-ui://app/", let at = try? js(look) as? Double, at > 0 { return at }
            pause(0.2)
        }
        throw QCError("Timed out waiting for the Home of this phone's Engine:\n\(app.debugDescription)")
    }

    private func process(_ name: String) throws -> Int {
        (try state()["processes"] as? [String: Int])?[name] ?? 0
    }

    private func coreSays(_ text: String) throws -> Bool {
        (try js("return document.getElementById('state').textContent", in: "core") as? String ?? "").contains(text)
    }

    private func phoneError() throws -> String {
        guard try connectScreenReady() else { return "" }
        return try js("return document.getElementById('phone-error').textContent", in: "connect") as? String ?? ""
    }

    /// What this machine sees of the app and the simulator does not (mobile/scripts/ios-sites.mjs).
    private func host(_ path: String) throws -> [String: Any] {
        let (status, data) = try http(7861, "GET", path)
        guard status == 200 else { throw QCError("\(path) answered \(status)") }
        return try JSONSerialization.jsonObject(with: data) as? [String: Any] ?? [:]
    }
}
