import Foundation
import XCTest

/// The Engine on this phone and one on another device, each reached on the screen as a person reaches it, which
/// mobile/scripts/emulator-this-phone.mjs checks on Android. The workflow runs each test on an app that was never opened:
/// the first on a debug build, the second on the release build, which has no driver to ask. How long a start takes is timed in mobile/scripts/ios-interface.mjs: a UI test
/// reads the screen through the system's accessibility, and a start takes several times longer while one runs.
final class ThisPhoneTests: QCTestCase {
    private let folder = "From the couch"
    private let started = "The Engine on this phone starts"

    /// The address of the client's link that shows the connect screen (packages/client/src/lib/phone-app.ts).
    private let change = "marinara-engine-app:change"
    private let drafts = (phone: "To the lighthouse", other: "And back again")

    func testTheChoice() throws {
        let engine = try setting("ENGINE_LOCAL")
        app.launchArguments = []
        app.launch()

        let yes = app.webViews.buttons["Yes"]
        let accept = app.webViews.buttons["Accept"]
        try step("a fresh install asks for the age before anything else, and a No leaves a last word and no button") {
            XCTAssertTrue(yes.waitForExistence(timeout: 120), "the question")
            XCTAssertEqual(try connectView(), "", "nothing else is on the screen")
            shot("this-phone-0-age")
            let last = app.webViews.staticTexts["You can close the app now."]
            try tap(app.webViews.buttons["No"], until: "the last word", timeout: 30) { last.exists }
            XCTAssertEqual(app.webViews.buttons.count, 0, "there is nothing to tap")
            XCTAssertEqual(app.state, .runningForeground, "the app does not close itself")
            shot("this-phone-0-adults-only")
        }

        try step("opened again, it asks again, and after a Yes only the terms, until they are accepted") {
            relaunch()
            XCTAssertTrue(yes.waitForExistence(timeout: 120), "the question again")
            try tap(yes, until: "the terms", timeout: 30) { accept.exists }
            relaunch()
            XCTAssertTrue(accept.waitForExistence(timeout: 120), "the terms after a relaunch")
            XCTAssertFalse(yes.exists, "the question is answered")
            shot("this-phone-0-terms")
            accept.tap()
        }

        try step("a fresh install shows one button, and nothing to type into") {
            try waitForStart("1-start")
            XCTAssertFalse(addressField.exists, "the connect box is not there yet")
            XCTAssertFalse(app.keyboards.firstMatch.exists, "no keyboard over the screen")
            XCTAssertEqual(try connectField(), "")
            try checkNothingScrolls("with the start button")
            XCTAssertEqual(try process("core"), 0, "nothing starts the core before a tap")
            XCTAssertEqual(try logged(started), 0)
        }

        try step("the small text opens the connect box in its place, with the keyboard, and the box leads back") {
            elsewhereButton.tap()
            XCTAssertTrue(addressField.waitForExistence(timeout: 15), "the address field")
            try waitFor("the keyboard", timeout: 15) { app.keyboards.firstMatch.exists }
            XCTAssertFalse(startButton.exists, "the start button gave its place")
            try checkNothingScrolls("with the connect box and the keyboard")
            pause(1)
            shot("this-phone-1-box")
            backToStart.tap()
            try waitForStart("1-start-again")
            XCTAssertFalse(addressField.exists, "the connect box has gone")
            try waitFor("the keyboard to go", timeout: 15) { !app.keyboards.firstMatch.exists }
        }

        try step("a tap on the start button leads to the Home of the phone's Engine") {
            startButton.tap()
            try waitForPhoneHome()
            let bridge = try js("return [window.Capacitor, window.webkit?.messageHandlers?.bridge].map(String).join()")
            XCTAssertEqual(bridge as? String, "undefined,undefined", "the interface cannot call the app's plugins")
            skipTutorial()
            shot("this-phone-2-home")
        }

        try step("a new folder is still there after a relaunch, which opens this phone's Engine without the screen") {
            try makeFolder()
            leaveAndOpen()
            try waitForPhoneHome()
            XCTAssertEqual(try logged("The connect screen shows"), 0)
            try waitForFolder()
            shot("this-phone-3-relaunched")
        }

        // IPhoneTests picks the quick action on the Home Screen itself, where XCTest waits two minutes for the system's
        // animations to end.
        try step("Change server opens the connect box here, without the keyboard, and the phone's Engine runs on") {
            try showConnectScreen()
            XCTAssertEqual(try connectView(), "box")
            XCTAssertTrue(addressField.waitForExistence(timeout: 15), "the address field")
            XCTAssertFalse(app.keyboards.firstMatch.exists, "no keyboard that nobody asked for")
            XCTAssertEqual(try connectField(), "", "no address is saved yet")
            shot("this-phone-4-change-server")
            backToStart.tap()
            try waitForStart("4-back-to-the-start")
            startButton.tap()
            try waitForPhoneHome()
            XCTAssertEqual(try logged(started), 1, "Change server leaves the core running")
        }

        let phoneChat = try makeChat()
        try step("Settings, Advanced leads from this phone's Engine to one on another device") {
            try checkUserAgent()
            try openAdvanced("Connect to another device", "marinara-ui://app")
            shot("this-phone-4-settings")
            try refuseChange("marinara-ui://app")
            try markConnectPage()
            try typeAndLeave(drafts.phone, "Connect to another device")
            XCTAssertEqual(try connectView(), "box")
            XCTAssertNotEqual(try process("core"), 0, "the phone's Engine goes on behind the screen")
            addressField.tap()
            addressField.typeText(String(engine.dropFirst("http://".count)) + "\n")
            try waitFor("the other Engine's Home", timeout: 180) { try engineHomeLoaded(engine) }
            try waitFor("the core on this phone to stop", timeout: 20) { try process("core") == 0 }
            relaunch()
            try waitFor("the other Engine's Home after a relaunch", timeout: 120) { try engineHomeLoaded(engine) }
            XCTAssertEqual(try logged(started), 0, "the Engine chosen last opens, and only that one")
        }

        let otherChat = try makeChat()
        // FilesTests answers iOS's question with a yes.
        try step("a no to notifications from the other Engine's page shows where to allow them, and iOS asks once") {
            try openReplySwitch()
            XCTAssertEqual(try replySwitch(), "off default")
            XCTAssertFalse(springboard.alerts.firstMatch.exists, "nothing has asked yet")
            try tapReplySwitch()
            let question = springboard.alerts.firstMatch
            do {
                try waitFor("iOS's question") { question.exists }
            } catch {
                if let state = try? replySwitch() { print("[mobile-qc] no notification prompt, switch and permission: \(state)") }
                throw error
            }
            let no = question.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Don'")).firstMatch
            try tap(no, until: "the question to close", timeout: 30) { !question.exists }
            XCTAssertEqual(
                try replySwitch(after: "Your phone blocks this app's notifications. In your phone's settings"), "off denied")
            shot("this-phone-4-notifications-refused")
            try tapReplySwitch()
            pause(3)
            XCTAssertFalse(springboard.alerts.firstMatch.exists, "iOS asks once")
            XCTAssertEqual(try replySwitch(), "off denied")
            try click("Close panel")
        }

        try step("Settings, Advanced leads from the other Engine to the start button, and that to this phone's data") {
            try checkUserAgent()
            try openAdvanced("Switch Engine", engine)
            shot("this-phone-4-settings-other-engine")
            try refuseChange(engine)
            try markConnectPage()
            try typeAndLeave(drafts.other, "Switch Engine")
            XCTAssertEqual(try connectView(), "start")
            XCTAssertEqual(try connectField(), engine, "the address stays saved")
            try waitForStart("4-start-with-an-address")
            startButton.tap()
            try waitForPhoneHome()
            XCTAssertEqual(try draft(of: phoneChat), drafts.phone, "the draft typed just before the switch")
            try waitForFolder()
        }

        try step("the icon chosen in Settings, Appearance is the app's after a relaunch, and the first one comes back") {
            try js("marinaraAppIcon.choose('Gone'); marinaraAppIcon.choose('../AppIcon'); return true")
            XCTAssertEqual(try openIcons(), "Default")
            for name in ["Pesto", "Default"] {
                // By its kind: the list has other settings with a "Default".
                let icon = app.webViews.otherElements[name].firstMatch
                // A list that just opened may still move.
                try waitFor("\(name) on the screen", timeout: 30) {
                    _ = try js("document.querySelector('#settings-control-app-icon').scrollIntoView({ block: 'center' }); return true")
                    return icon.isHittable
                }
                let message = springboard.alerts.firstMatch
                try tap(icon, until: "iOS's message about the new icon", timeout: 30) { message.exists }
                shot("this-phone-4-icon-\(name)")
                message.buttons.firstMatch.tap()
                try waitFor("the mark on \(name)", timeout: 15) { try markedIcon() == name }
                XCUIDevice.shared.press(.home)
                pause(3)
                let onHome = springboard.icons["Marinara Engine"]
                for _ in 0..<3 where !onHome.isHittable { springboard.swipeLeft(); pause(1) }
                shot("this-phone-4-home-screen-\(name)")
                relaunch()
                try waitForPhoneHome()
                XCTAssertEqual(try openIcons(), name, "after a relaunch")
            }
        }

        try step("when iOS ends the core's page three times in a row, the screen says so and waits for a tap") {
            for ends in 1...3 {
                try waitFor("the core to be ready") { try coreSays("is ready") }
                try kill("core")
                if ends < 3 { try waitFor("the core to start again") { try logged("(\(ends) in two minutes)") == 1 } }
            }
            try waitFor("the reason") { try phoneError().contains("three times in a row") }
            XCTAssertEqual(try process("core"), 0, "the core gave its memory back")
            XCTAssertTrue(app.webViews.buttons["Try again"].waitForExistence(timeout: 15), "the way to start again")
            pause(1)
            shot("this-phone-5-crashed")
        }

        try step("a start that fails says why, and Try again starts it with its data") {
            let retry = app.webViews.buttons["Try again"]
            try setFilesFault(["open": "EIO"])
            retry.tap()
            try waitFor("the reason") { try phoneError().contains("could not start") }
            shot("this-phone-6-start-failed")
            try checkNothingScrolls("with a failed start")
            try setFilesFault(["open": "ENOSPC"])
            retry.tap()
            try waitFor("the full storage as the reason") { try phoneError().contains("storage is full") }
            try setFilesFault([:])
            retry.tap()
            try waitForPhoneHome()
            try waitForFolder()
        }

        try step("a phone whose iOS is too old gets the connect box alone, with the reason") {
            app.launchEnvironment["MARINARA_DRIVER_OLD_SYSTEM"] = "1"
            relaunch()
            try waitFor("the connect box", timeout: 120) { addressField.exists }
            shot("this-phone-7-old-system")
            XCTAssertFalse(backToStart.exists, "no way back to a button that is not there")
            XCTAssertFalse(startButton.exists)
            let text = try js("return document.getElementById('needs').textContent", in: "connect") as? String ?? ""
            print("[mobile-qc] the screen says: \(text)")
            XCTAssertTrue(text.contains("update iOS to version 17.4 or newer"), text)
            try checkNothingScrolls("on a phone that is too old")
            XCTAssertEqual(try logged(started), 0, "though this phone was chosen last")
        }

        try step("the draft typed on the other Engine is still there") {
            addressField.tap()
            addressField.typeText("\n")
            try waitFor("the other Engine's Home", timeout: 180) { try engineHomeLoaded(engine) }
            XCTAssertEqual(try draft(of: otherChat), drafts.other)
        }
    }

    /// The release build, seen through the screen alone. setUp() asks for the driver as for a debug build.
    func testTheReleaseBuild() throws {
        app.launch()

        try step("the release build shows the start button, listens on no port and has not started the core") {
            try waitForStart("release-1-start")
            pause(3)
            XCTAssertThrowsError(try http(Self.driverPort, "GET", "/state"), "something listens on the driver's port")
            XCTAssertEqual(try host("/qc/app")["engineFolder"] as? Bool, false, "the core made its folder before the choice")
        }

        try step("a tap on the start button leads to the Home of the phone's Engine") {
            startButton.tap()
            passLanguageScreen()
            try waitFor("Home", timeout: 180) { named("Home").exists }
            skipTutorial()
            shot("this-phone-release-2-home")
            XCTAssertEqual(try host("/qc/app")["engineFolder"] as? Bool, true, "the core's folder is where the check looks")
            XCTAssertThrowsError(try http(Self.driverPort, "GET", "/state"), "something listens on the driver's port")
        }

        try step("a new folder is still there after a relaunch, which opens this phone's Engine without the screen") {
            try makeFolder()
            leaveAndOpen()
            try waitFor("Home", timeout: 180) { named("Home").exists }
            XCTAssertFalse(startButton.exists)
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

    private func waitForStart(_ name: String) throws {
        try waitFor("the start button", timeout: 120) { startButton.exists && elsewhereButton.exists }
        shot("this-phone-\(name)")
    }

    /// Makes a folder for characters, as something small that the phone's Engine keeps.
    private func makeFolder() throws {
        let newFolder = app.webViews.buttons["New folder"].firstMatch
        try openCharacters(until: newFolder)
        let name = app.webViews.textFields
            .matching(NSPredicate(format: "placeholderValue == %@ OR label == %@", "Folder name", "Folder name")).firstMatch
        try tap(newFolder, until: "the new folder's name", timeout: 30) { name.exists }
        name.tap()
        name.typeText(folder + "\n")
        XCTAssertTrue(shownFolder.waitForExistence(timeout: 30), "the new folder")
    }

    private var shownFolder: XCUIElement {
        app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", folder)).firstMatch
    }

    /// The client opens the panel that was open last by itself.
    private func waitForFolder() throws {
        if !shownFolder.waitForExistence(timeout: 20) { try openCharacters(until: shownFolder) }
    }

    /// Opens the client's list of characters from its menu, unless it is open: the menu's entry would then close it, as
    /// More closes a menu that is open. So a second tap comes only while the screen shows that the first one was lost.
    private func openCharacters(until element: XCUIElement) throws {
        let list = named("Characters, region")
        if !list.exists {
            let more = named("More")
            try waitFor("the client's menu", timeout: 30) { more.isHittable }
            let menu = named("More destinations")
            try tap(more, until: "the menu to open", timeout: 30) { menu.exists }
            let characters = menu.buttons["Characters"]
            XCTAssertTrue(characters.waitForExistence(timeout: 15), "the menu's Characters")
            try tap(characters, until: "the list of characters", timeout: 30) { list.exists }
            // The client can open the list by itself just after the look above. Then the menu stays open over it, and a tap
            // on Characters would close the list.
            if !menu.waitForNonExistence(timeout: 5) {
                try tap(more, until: "the menu to close", timeout: 30) { !menu.exists }
            }
        }
        guard element.waitForExistence(timeout: 30) else {
            throw QCError("The client's list of characters does not show \(element)")
        }
    }

    // MARK: Settings, Advanced

    /// Makes a chat, which the page opens at its next load, and answers its id.
    private func makeChat() throws -> String {
        // A first visit closes the chat and asks about the introduction.
        try waitFor("the end of the tutorial") {
            try js(
                "[...document.querySelectorAll('button')].find((one) => ['Skip tutorial', 'No'].includes(one.innerText.trim()))"
                    + "?.click(); const state = JSON.parse(localStorage.getItem('marinara-engine-ui'))?.state; "
                    + "return state?.hasCompletedOnboarding === true && state.aiIntroduction?.status !== 'new'"
            ) as? Bool == true
        }
        let id = try js(
            "const answer = await fetch('/api/chats', { method: 'POST', "
                + "headers: { 'content-type': 'application/json', 'x-marinara-csrf': '1' }, "
                + "body: JSON.stringify({ name: 'A draft', mode: 'roleplay', characterIds: [] }) }); "
                + "const { id } = await answer.json(); localStorage.setItem('marinara-active-chat-id', id); return id")
        return try XCTUnwrap(id as? String)
    }

    /// Opens that chat, and Settings, Advanced over it, up to the link of this name.
    private func openAdvanced(_ link: String, _ origin: String) throws {
        try js("setTimeout(() => location.reload(), 0); return true")
        pause(2)
        try waitFor("the chat's message box", timeout: 120) {
            try enginePage(origin) && js("return !!document.querySelector('textarea')") as? Bool == true
        }
        for (what, name) in [
            ("button", "More"), ("[role=menuitem]", "Settings"), ("[role=tab]", "Advanced"), ("button", "All settings"),
        ] {
            try waitFor("\"\(name)\"", timeout: 30) {
                try js(
                    "const one = [...document.querySelectorAll(\(quote(what)))].find((one) => one.getClientRects().length && "
                        + "(one.getAttribute('aria-label') || one.innerText).trim() === \(quote(name))); one?.click(); return !!one"
                ) as? Bool == true
            }
        }
        try waitFor("the link, with no welcome over it", timeout: 30) {
            try uncover()
            return try js(
                "const welcome = [...document.querySelectorAll('button')].find((one) => one.getClientRects().length && "
                    + "['Skip tutorial', 'No'].includes(one.innerText.trim())); if (welcome) return void welcome.click(); "
                    + "const link = document.querySelector('a[href=\(quote(change))]'); link?.scrollIntoView({ block: 'center' }); "
                    + "return link?.innerText.trim()"
            ) as? String == link
        }
        pause(1)
    }

    /// Opens Settings, Appearance up to the icons, and answers the name of the marked one.
    private func openIcons() throws -> String? {
        try waitFor("the icons", timeout: 60) {
            // The chat's help can open just before Settings does and then lies over it.
            try uncover()
            return try js(
                "const name = (one) => (one.getAttribute('aria-label') || one.innerText).trim(); const click = (what, names) => "
                    + "{ const one = [...document.querySelectorAll(what)].find((one) => one.getClientRects().length && "
                    + "names.includes(name(one))); one?.click(); return !!one }; "
                    + "if (click('button', ['Skip tutorial', 'No'])) return false; "
                    + "const icons = document.querySelector('#settings-control-app-icon'); "
                    + "if (icons?.getClientRects().length) { icons.scrollIntoView({ block: 'center' }); return true } "
                    + "const topic = document.querySelector('#settings-topic-app-style'); topic?.click(); "
                    + "topic || click('[role=tab]', ['Appearance']) || click('[role=menuitem]', ['Settings']) || click('button', ['More']); "
                    + "return false"
            ) as? Bool == true
        }
        pause(1)
        return try markedIcon()
    }

    private func markedIcon() throws -> String? {
        try js(
            "return document.querySelector('#settings-control-app-icon input:checked')?.closest('label').innerText.trim()"
        ) as? String
    }

    /// A script that goes to the address, a link to another address of the scheme and a tap on a link in a frame lead
    /// nowhere.
    private func refuseChange(_ origin: String) throws {
        let refused = "Refused to show the connect screen"
        let before = try logged(refused)
        try js(
            "const other = document.createElement('a'); other.href = '\(change)?now'; other.click(); "
                + "await new Promise((resolve) => setTimeout(resolve, 500)); location.href = '\(change)'; return true")
        try waitFor("the app to refuse the script and the other address", timeout: 15) { try logged(refused) == before + 2 }
        try js(
            "const frame = document.createElement('iframe'); frame.id = 'qc-frame'; "
                + "frame.srcdoc = '<a href=\"\(change)\" target=\"_top\">In a frame</a>'; frame.style.cssText = "
                + "'position: fixed; top: 160px; left: 0; width: 240px; height: 90px; z-index: 2147483647; background: #fff'; "
                + "const loaded = new Promise((resolve) => (frame.onload = resolve)); document.body.append(frame); await loaded; "
                + "frame.contentDocument.querySelector('a').style.cssText = 'display: block; height: 70px'; return true")
        let link = app.webViews.links["In a frame"]
        XCTAssertTrue(link.waitForExistence(timeout: 15), "the frame's link")
        try tap(link, until: "the app to refuse the frame", timeout: 45) { try logged(refused) >= before + 3 }
        try js("document.getElementById('qc-frame').remove(); return true")
        XCTAssertTrue(try enginePage(origin), "the Engine's page is still in front")
        XCTAssertEqual(app.state, .runningForeground, "no other app came to the front")
    }

    /// Types a draft and taps the link in one go, before the client would have saved the draft by itself.
    private func typeAndLeave(_ draft: String, _ link: String) throws {
        let button = named(link)
        try waitFor("the link on the screen", timeout: 15) { button.isHittable }
        // The tap itself, a moment before the page sees it: the UI test's own steps are far apart.
        try js(
            "document.querySelector('a[href=\(quote(change))]').addEventListener('click', () => { "
                + "const box = document.querySelector('textarea'); "
                + "Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, \(quote(draft))); "
                + "box.dispatchEvent(new Event('input', { bubbles: true })) }, true); return true")
        button.tap()
        try waitFor("the connect screen", timeout: 30) { try connectScreenReady() }
    }

    private func draft(of chat: String) throws -> String? {
        try js(
            "return Object.fromEntries(JSON.parse(localStorage.getItem('marinara-input-drafts') || '[]'))[\(quote(chat))]"
        ) as? String
    }

    // MARK: Through the driver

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
}
