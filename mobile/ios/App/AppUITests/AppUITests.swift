import Foundation
import UIKit
import XCTest

/// The iPhone check, which mobile/scripts/emulator-smoke.mjs is on Android. The tests run in their order, each from a
/// new launch, and later ones carry on from the address and sign-in the first one saved.
final class IPhoneTests: QCTestCase {
    func test1ConnectSignInAndChangeServer() throws {
        let remote = try setting("ENGINE_REMOTE")
        let user = try setting("ENGINE_USER")
        let password = try setting("ENGINE_PASSWORD")
        app.launch()

        try step("first launch shows the connect screen") {
            try waitFor("the connect screen") { try connectScreenReady() }
            XCTAssertEqual(try connectView(), "start")
            XCTAssertEqual(try connectField(), "")
            shot("01-connect-screen")
        }

        try step("the link at its foot shows the third-party notices, and Back returns to the screen as it was") {
            let field = "document.getElementById('address').value"
            try js("\(field) = 'typed before'; document.getElementById('notices-link').click(); return true", in: "connect")
            try waitFor("the notices", timeout: 15) {
                try js(
                    "return !document.getElementById('notices').hidden && "
                        + "document.querySelector('#notices pre').textContent.includes('\\n@capacitor/ios ')",
                    in: "connect"
                ) as? Bool == true
            }
            let back = app.webViews.buttons["Back"]
            XCTAssertTrue(back.waitForExistence(timeout: 15), "the notices' Back button")
            pause(1)
            shot("01b-third-party-notices")
            back.tap()
            try waitFor("the start button again", timeout: 15) {
                try js("return !document.querySelector('main').hidden", in: "connect") as? Bool == true
            }
            XCTAssertTrue(startButton.isEnabled, "the start button")
            XCTAssertEqual(try connectField(), "typed before", "the connect box keeps what was typed")
            try js("\(field) = ''; return true", in: "connect")
        }

        try step("an address where nothing answers, typed with the keyboard, gives a plain error and a way to retry") {
            elsewhereButton.tap()
            XCTAssertTrue(addressField.waitForExistence(timeout: 15), "the address field")
            try waitFor("the keyboard, without a tap on the field", timeout: 15) { app.keyboards.firstMatch.exists }
            addressField.typeText("127.0.0.1:9\n")
            try waitFor("the error", timeout: 30) { try !connectError().isEmpty }
            let button = try js("return document.querySelector('form [type=submit]').textContent", in: "connect") as? String
            XCTAssertEqual(button, "Try again")
            shot("02-unreachable")
            try checkConnectScreenFits("after the first try")
        }

        // The simulator does not zoom the page for a tap on a field that already has the focus, so this tap is on a field
        // without it.
        try step("a tap on the address field, and typing, leave the page as wide as the screen") {
            let field = addressField
            try js("document.getElementById('address').blur(); return true", in: "connect")
            field.tap()
            try waitFor("the keyboard", timeout: 15) { app.keyboards.firstMatch.exists }
            pause(2)
            shot("02b-address-field")
            try checkConnectScreenFits("after the tap")
            try checkNothingScrolls("with the keyboard and an error")
            let retry = app.webViews.buttons["Try again"].frame
            XCTAssertLessThanOrEqual(retry.maxY, app.keyboards.firstMatch.frame.minY, "Try again is above the keyboard")
            field.typeText("9")
            try checkConnectScreenFits("after typing")
        }

        try step("an address that redirects to no web page gives an error, and the app stays on the connect screen") {
            try typeAddress(redirecting)
            try waitFor("the error", timeout: 30) { try connectError().contains("keeps redirecting, or leads nowhere") }
            XCTAssertEqual(try state()["front"] as? String, "connect")
        }

        try step("connecting to \(remote) (typed without http://), where the Engine wants a login") {
            let typed = String(remote.dropFirst("http://".count))
            try typeAddress(typed)
            try waitFor("the Engine's sign-in page or the local network prompt", timeout: 120) {
                try springboard.alerts.firstMatch.exists || enginePage(remote, path: "/login")
            }
            if springboard.alerts.firstMatch.exists {
                // A phone asks once before the app reaches the local network; the simulator may not.
                shot("03-local-network-prompt")
                try allowPrompt(reason: "on your own network")
                try waitFor("the Engine or an error") {
                    try enginePage(remote, path: "/login")
                        || (state()["front"] as? String == "connect" && !connectError().isEmpty)
                }
                if try state()["front"] as? String == "connect" {
                    print("[mobile-qc] the check ended while the prompt showed: \(try connectError())")
                    try typeAddress(typed)
                }
            }
            try waitFor("the Engine's sign-in page", timeout: 120) { try enginePage(remote, path: "/login") }
            shot("03-engine-sign-in-page")
        }

        try step("the sign-in page, which has no viewport-fit=cover, stays below the status bar, with dark text above it") {
            // The page follows the system's appearance, light in the simulator.
            try waitFor("dark status bar text on the light page", timeout: 15) {
                try state()["statusBarText"] as? String == "dark"
            }
            let badge = app.webViews.staticTexts.matching(NSPredicate(format: "label ==[c] %@", "Sign in")).firstMatch
            XCTAssertTrue(badge.waitForExistence(timeout: 15), "the page's Sign in badge")
            let top = (try state()["safeArea"] as? [String: Any])?["top"] as? Double ?? 0
            print("[mobile-qc] the badge's top: \(badge.frame.minY), the safe area's: \(top)")
            XCTAssertGreaterThan(top, 0)
            XCTAssertGreaterThanOrEqual(Double(badge.frame.minY), top, "the page starts below the status bar")
        }

        try step("a relaunch goes straight to the Engine") {
            try relaunchToEngine("the Engine's sign-in page") { try enginePage(remote, path: "/login") }
            XCTAssertEqual(try logged("The connect screen shows"), 0)
            shot("04-relaunch")
        }

        try step("a link to another site opens in Safari, and the app stays on the Engine") {
            try js("location.href = 'https://example.com/'; return true")
            XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 30), "Safari in front")
            comeBack()
            XCTAssertTrue(try enginePage(remote, path: "/login"))
        }

        let dialogUser = app.textFields["sign_in_user"]
        let dialogPassword = app.secureTextFields["sign_in_password"]
        let remember = app.switches["sign_in_remember"]
        func signInWithTheDialog(remembering: Bool, shotName: String? = nil) throws {
            XCTAssertTrue(dialogUser.waitForExistence(timeout: 30), "the app's sign-in dialog")
            XCTAssertEqual(remember.value as? String, "0", "Remember on this phone starts off")
            dialogUser.tap()
            dialogUser.typeText(user)
            dialogPassword.tap()
            dialogPassword.typeText(password)
            if remembering {
                remember.tap()
                XCTAssertEqual(remember.value as? String, "1")
            }
            if let shotName { shot(shotName) }
            app.buttons["sign_in_button"].tap()
        }
        /// On the CI runner's simulator this answer has taken 20 to 92 seconds after the dialog closed, and longer while
        /// the runner stalls.
        func apiAnswered() throws -> Bool {
            try enginePage(remote, path: "/api/chats")
                && (js("return document.body.innerText.trim()") as? String ?? "").hasPrefix("[")
        }

        try step("an HTTP Basic challenge opens the app's sign-in dialog, with Remember on this phone off") {
            try js("location.href = '/api/chats'; return true")
            try signInWithTheDialog(remembering: false, shotName: "05-sign-in-dialog")
            try waitFor("the Engine's answer after signing in", timeout: 180) { try apiAnswered() }
            shot("06-signed-in")
        }

        try step("after a relaunch the dialog asks again, and this time the password is remembered") {
            try relaunchToEngine("the Engine") { try enginePage(remote, path: "/login") }
            try js("location.href = '/api/chats'; return true")
            try signInWithTheDialog(remembering: true)
            try waitFor("the Engine's answer after signing in", timeout: 180) { try apiAnswered() }
            XCTAssertGreaterThan(try state()["rememberedPasswords"] as? Int ?? 0, 0, "the keychain holds the password")
        }

        try step("after another relaunch the remembered password signs in without the dialog") {
            try relaunchToEngine("the Engine") { try enginePage(remote, path: "/login") }
            try js("location.href = '/api/chats'; return true")
            try waitFor("the Engine's answer", timeout: 180) { try apiAnswered() }
            XCTAssertFalse(dialogUser.exists, "no dialog")
            XCTAssertEqual(try logged("Asked for a sign-in"), 0)
            // WebKit offers the remembered password itself, so the app's own fallback may not be asked.
            print("[mobile-qc] the app signed in with the remembered password itself: \(try logged("remembered password"))")
        }

        try step("the Engine's own login page with the keyboard, and its session survives a relaunch") {
            try js("location.href = '/login'; return true")
            try waitFor("the Engine's sign-in page") { try enginePage(remote, path: "/login") }
            let name = app.webViews.textFields["Username"]
            XCTAssertTrue(name.waitForExistence(timeout: 15), "the login page's Username field")
            name.tap()
            try waitFor("the keyboard", timeout: 15) { app.keyboards.firstMatch.exists }
            name.typeText(user)
            let secret = app.webViews.secureTextFields["Password"]
            secret.tap()
            secret.typeText(password)
            let visible = try js(
                "const box = document.activeElement.getBoundingClientRect(); const view = visualViewport; "
                    + "return box.top >= 0 && box.bottom <= view.offsetTop + view.height"
            )
            XCTAssertEqual(visible as? Bool, true, "the focused field shows above the keyboard")
            shot("07-keyboard")
            secret.typeText("\n")
            try waitFor("the Engine's Home", timeout: 180) { try engineHomeLoaded(remote) }
            pause(3)
            shot("08-engine-home-signed-in")
            try relaunchToEngine("the Engine's Home, still signed in", timeout: 180) { try engineHomeLoaded(remote) }
        }

        try step("Change server, the Home Screen quick action, shows the start button, and the saved address behind it") {
            try markConnectPage()
            XCUIDevice.shared.press(.home)
            let icon = springboard.icons["Marinara Engine"]
            XCTAssertTrue(icon.waitForExistence(timeout: 15), "the app's icon")
            var swipes = 0
            while !icon.isHittable, swipes < 4 {
                springboard.swipeLeft()
                swipes += 1
            }
            // The Home Screen never rests under an icon's menu.
            waitForRest(atMost: 5)
            icon.press(forDuration: 1.5)
            let action = springboard.buttons["Change server"]
            if !action.waitForExistence(timeout: 30) {
                // A slow Home Screen takes the hold for "edit the Home Screen". Home ends that.
                XCUIDevice.shared.press(.home)
                icon.press(forDuration: 1)
            }
            XCTAssertTrue(action.waitForExistence(timeout: 30), "the quick action")
            shot("09-quick-action")
            action.tap()
            XCTAssertTrue(app.wait(for: .runningForeground, timeout: 30))
            try waitFor("the connect screen") { try connectScreenReady() }
            XCTAssertEqual(try connectField(), remote)
            XCTAssertEqual(try connectView(), "start")
            XCTAssertTrue(startButton.isEnabled, "the start button")
            shot("10-change-server")
        }
    }

    func test2StandInSiteBoundaryAndFiles() throws {
        app.launch()
        try showConnectScreen()

        try step("the connect screen has Capacitor's bridge, so the checks below would see one") {
            let found = try js(
                "return typeof window.Capacitor + ' ' + typeof window.webkit?.messageHandlers?.bridge?.postMessage",
                in: "connect"
            )
            XCTAssertEqual(found as? String, "object function")
        }

        try step("connecting to \(site), a site that stands in for an Engine") {
            try typeAddress(site)
            try waitFor("the site and both frames' reports") {
                try enginePage(site) && js("return window.qcFrames.length") as? Int == 2
            }
        }

        try step("the page and its frames have no Capacitor and no message handler, and a message goes nowhere") {
            XCTAssertEqual(
                try js("return typeof window.Capacitor + ' ' + typeof window.webkit") as? String,
                "undefined undefined"
            )
            let posted = try js(
                "try { window.webkit.messageHandlers.bridge.postMessage({}); return 'sent' } catch (error) { return error.name }"
            )
            XCTAssertEqual(posted as? String, "TypeError")
            XCTAssertEqual(try state()["engineUserScripts"] as? Int, 2, "engine-page.js in the page's world and in the app's own")
            XCTAssertEqual(
                try js("return Object.keys(window.MarinaraAndroid).join()") as? String,
                "termsVersion,getNotificationPermission,requestNotificationPermission,showNotification",
                "the page has the notification functions of the old Android app and nothing else of it, and the accepted terms"
            )
            let frames = try js("return window.qcFrames") as? [[String: Any]] ?? []
            print("[mobile-qc] the frames found: \(frames)")
            XCTAssertEqual(Set(frames.compactMap { $0["origin"] as? String }), [site, "http://localhost:\(Self.sitePort)"])
            for frame in frames {
                XCTAssertEqual(frame["capacitor"] as? String, "undefined")
                XCTAssertEqual(frame["webkit"] as? String, "undefined")
                XCTAssertEqual(frame["notifications"] as? String, "undefined")
                XCTAssertEqual(frame["bridge"] as? String, "TypeError")
                XCTAssertNotEqual(frame["microphone"] as? String, "granted")
            }
        }

        try step("the page has iOS ask for notifications, and one shows while the app is off the screen, in the app's words") {
            try js("window.qcSaid = []; addEventListener('marinara:native-notification-permission', "
                + "(event) => qcSaid.push(event.detail)); return true")
            XCTAssertEqual(try js("return MarinaraAndroid.getNotificationPermission()") as? String, "default")
            XCTAssertFalse(springboard.alerts.firstMatch.exists, "nothing has asked yet")
            try js("MarinaraAndroid.requestNotificationPermission(); return true")
            do {
                try allowPrompt(reason: "Would Like to Send You Notifications")
            } catch {
                // An answer that fails too must not hide the first error.
                let heard = (try? js("return qcSaid.join()")) ?? "no answer"
                print("[mobile-qc] without the prompt the page heard: \(heard)")
                throw error
            }
            try waitFor("the page to hear of it", timeout: 15) { try js("return qcSaid.join()") as? String == "granted" }
            // On a machine without processor time to spare the page may not run off the screen, so the test leaves up to
            // three times and then says so instead of failing (see FilesTests.testNotifications).
            var shown: [[String: String]] = []
            var spare = 0.0
            for _ in 1...3 where shown.isEmpty {
                try js("addEventListener('visibilitychange', () => MarinaraAndroid.showNotification('New message from Ada', "
                    + "'What the message says', 'qc'), { once: true }); return true")
                spare = max(spare, try idle {
                    XCUIDevice.shared.press(.home)
                    pause(8)
                })
                app.activate()
                XCTAssertTrue(app.wait(for: .runningForeground, timeout: 30))
                shown = try notifications()
            }
            if shown.isEmpty, spare < 10 {
                return print("[mobile-qc] not shown, as this machine left the app no processor time: \(spare)% was idle")
            }
            XCTAssertEqual(
                shown,
                [["id": "reply qc", "title": "New message from Ada", "body": "Open Marinara to read it."]]
            )
        }

        try step("the status bar's text follows the page: light on a dark page, dark on a light one") {
            let light = "document.querySelector('meta[name=theme-color]').content = "
            try waitFor("light text on the dark page", timeout: 15) { try state()["statusBarText"] as? String == "light" }
            try js(light + "document.body.style.background = 'rgb(250, 248, 245)'; return true")
            try waitFor("dark text on the light page", timeout: 15) { try state()["statusBarText"] as? String == "dark" }
            shot("11-light-page-status-bar")
            try js(light + "document.body.style.background = '#121114'; return true")
            try waitFor("light text again", timeout: 15) { try state()["statusBarText"] as? String == "light" }
        }

        try step("another port of the same host asks for a login in an image and a frame: no dialog, the app cancels it, "
            + "and the site's own login still opens the dialog") {
            let dialog = app.textFields["sign_in_user"]
            let cancelled = try logged("Cancelled a sign-in")
            try js(
                "const other = location.protocol + '//' + location.hostname + ':\(Self.otherServicePort)'; "
                    + "window.qcOtherImage = new Image(); window.qcOtherImage.src = other + '/image.png'; "
                    + "const frame = document.createElement('iframe'); frame.id = 'qc-other-port'; "
                    + "frame.src = other + '/frame'; document.body.append(frame); return true"
            )
            try waitFor("the app to cancel the other port's sign-in", timeout: 30) {
                try logged("Cancelled a sign-in") > cancelled
            }
            pause(3)
            print("[mobile-qc] the app cancelled \(try logged("Cancelled a sign-in") - cancelled) sign-ins of port \(Self.otherServicePort)")
            XCTAssertFalse(dialog.exists, "no sign-in dialog for another port")
            XCTAssertEqual(try logged("Asked for a sign-in"), 0)
            XCTAssertEqual(try state()["presented"] as? String, "")
            try js(
                "document.getElementById('qc-other-port').remove(); "
                    + "window.qcOwnImage = new Image(); window.qcOwnImage.src = '/qc/basic'; return true"
            )
            XCTAssertTrue(dialog.waitForExistence(timeout: 30), "the app's sign-in dialog for the site's own origin")
            XCTAssertEqual(try logged("Asked for a sign-in"), 1)
            shot("11b-sign-in-dialog-own-origin")
            app.buttons["sign_in_cancel"].tap()
            try waitFor("the dialog to close", timeout: 15) { try state()["presented"] as? String == "" }
            // The dialog's own view goes a moment after it says it closed; a tap before then is lost.
            pause(2)
        }

        func reached() throws -> [[String: Any]] { try state()["reached"] as? [[String: Any]] ?? [] }
        /// Taps a button of the page and checks the file the save dialog offers, then cancels or saves it.
        func save(_ button: String, bytes: Data, save: Bool = false, shotName: String? = nil, named: (String) -> Bool)
            throws
        {
            let before = try reached().count
            try tapInPage(app.webViews.buttons[button], button)
            var file: [String: Any] = [:]
            try waitFor("the file in the save dialog") {
                let now = try state()
                let files = now["reached"] as? [[String: Any]] ?? []
                guard files.count > before, now["presented"] as? String == "UIDocumentPickerViewController" else {
                    return false
                }
                file = files[before]
                return true
            }
            let name = file["name"] as? String ?? ""
            print("[mobile-qc] \(button): the save dialog offers \(name), \(file["size"] ?? 0) bytes")
            XCTAssertTrue(named(name), "the name \(name)")
            XCTAssertEqual(file["size"] as? Int, bytes.count)
            XCTAssertEqual(file["sha256"] as? String, Self.sha256(bytes))
            // Another process draws the dialog, its buttons first and its contents after them. On CI's simulator the
            // buttons took 8 to 15 s, and longer than that on a busy runner.
            let cancel = app.buttons["Cancel"]
            XCTAssertTrue(cancel.waitForExistence(timeout: 60), "the save dialog's Cancel")
            pause(2)
            if let shotName { shot(shotName) }
            if save {
                let confirm = ["Save", "Move", "Export", "Done"].map { app.buttons[$0] }.first { $0.exists }
                if let confirm {
                    print("[mobile-qc] tapping \(confirm.label) in the save dialog")
                    confirm.tap()
                    try waitFor("the file saved", timeout: 30) { try logged("Saved \(name)") == 1 }
                } else {
                    print("[mobile-qc] the save dialog shows no button to save with:\n\(app.debugDescription)")
                    throw QCError("No button to save with in the save dialog")
                }
            } else {
                cancel.tap()
                try waitFor("the dialog cancelled", timeout: 30) { try logged("Cancelled saving \(name)") == 1 }
            }
            try waitFor("the dialog to close", timeout: 15) { try state()["presented"] as? String == "" }
            // The dialog's own view goes a moment after it says it closed; a tap before then is lost.
            pause(2)
        }

        try step("a 2.5 MiB blob the page saves through a link with a download name reaches the save dialog") {
            let bytes = Data((0..<2_621_440).map { (index: Int) -> UInt8 in UInt8((index * 7 + 3) % 256) })
            try save("Save blob", bytes: bytes, shotName: "12-save-dialog") { $0 == "mobile-qc-blob.bin" }
        }

        try step("a link on the Engine's origin with a download name") {
            let bytes = Data((0..<300_000).map { (index: Int) -> UInt8 in UInt8((index * 13 + 5) % 256) })
            try save("Save link", bytes: bytes) { $0 == "mobile-qc-link.bin" }
        }

        try step("a page load under /api/ that answers with a file once is saved from that answer, and the page stays") {
            let bytes = Data("mobile-qc: a file this address gives once".utf8)
            try save("Save backup", bytes: bytes) { $0 == "mobile-qc-once.zip" }
            let (_, data) = try http(Self.sitePort, "GET", "/qc/state")
            let requests = (try JSONSerialization.jsonObject(with: data) as? [String: Any])?["onceRequests"] as? Int
            XCTAssertEqual(requests, 1, "the address was requested once")
            XCTAssertTrue(try enginePage(site, path: "/"))
        }

        try step("a name with a path in it becomes a plain name") {
            try save("Save path", bytes: Data("path".utf8)) { name in
                name.hasSuffix("mobile-qc-path.txt") && !name.contains("/") && !name.hasPrefix(".")
            }
        }

        try step("a download whose answer comes from another origin, after a redirect, is refused before it is saved") {
            // The test driver starts it past the check of who offered it, and WebKit follows a redirect of a download
            // it was asked for, so the check of where the answer came from is the one that must stop it.
            let before = try reached().count
            try startDownload(site + "/files/elsewhere.bin")
            try waitFor("the app to refuse it", timeout: 30) {
                try logged("Refused a download whose answer came from http://localhost:\(Self.sitePort)", exactly: true) == 1
            }
            pause(2)
            XCTAssertEqual(try reached().count, before, "nothing from another origin reached the save dialog")
            XCTAssertEqual(try state()["presented"] as? String, "", "no save dialog and no alert")
        }

        try step("a link with a download name whose address redirects to another origin saves nothing, and the page "
            + "stays") {
            // WebKit may stop the download itself and load the other origin's address as a page, which the app opens
            // in Safari, or follow the redirect to an answer that the app refuses. Either way nothing is saved.
            let before = try reached().count
            let opened = try logged("Opened another site outside the app")
            let button = app.webViews.buttons["Save redirect"]
            try waitFor("the page's Save redirect button", timeout: 30) { button.isHittable }
            try js(
                "window.qcRedirectClicks = 0; document.getElementById('elsewhere').addEventListener('click', "
                    + "() => window.qcRedirectClicks++); return true"
            )
            for attempt in 1...3 {
                button.tap()
                // The app's own state answers while Safari is in front; the page's scripts may not.
                var sentAway = false
                for _ in 0..<20 where !sentAway {
                    pause(0.5)
                    sentAway = try logged("Opened another site outside the app") > opened
                }
                if sentAway {
                    print("[mobile-qc] the other origin's address opened in Safari")
                    _ = safari.wait(for: .runningForeground, timeout: 30)
                    comeBack()
                }
                if try js("return window.qcRedirectClicks") as? Int ?? 0 > 0 { break }
                guard attempt < 3 else { throw QCError("The taps on Save redirect did not reach the page") }
                print("[mobile-qc] the tap on Save redirect did not reach the page, so it is tried again")
            }
            pause(3)
            if try state()["presented"] as? String == "UIAlertController" {
                // A download WebKit stopped itself reaches the app as one that failed, which it reports.
                print("[mobile-qc] the app reports: \(app.alerts.firstMatch.label)")
                app.alerts.buttons["OK"].tap()
                try waitFor("the alert to close", timeout: 15) { try state()["presented"] as? String == "" }
                pause(2)
            }
            XCTAssertEqual(try reached().count, before, "nothing from another origin reached the save dialog")
            XCTAssertEqual(try state()["presented"] as? String, "")
            XCTAssertTrue(try enginePage(site, path: "/"), "the page stayed where it was")
        }

        try step("a file that downloads while a save dialog shows gets its own dialog once that one closes") {
            let before = try reached().count
            let shown = try logged("Showed the save dialog for")
            let cancelled = try logged("Cancelled saving")
            let cancel = app.buttons["Cancel"]
            func dialogUp() throws -> Bool { try state()["presented"] as? String == "UIDocumentPickerViewController" }
            try tapInPage(app.webViews.buttons["Save path"], "Save path")
            try waitFor("the first save dialog") { try dialogUp() }
            try startDownload(site + "/files/link.bin")
            try waitFor("the second file downloaded") { try reached().count == before + 2 }
            XCTAssertTrue(cancel.waitForExistence(timeout: 60), "the first save dialog's Cancel")
            pause(2)
            cancel.tap()
            try waitFor("the second file's save dialog") {
                try logged("Cancelled saving") == cancelled + 1 && logged("Showed the save dialog for") == shown + 2
                    && dialogUp()
            }
            print("[mobile-qc] the save dialog was shown again \(try logged("Showed the save dialog again")) times")
            XCTAssertTrue(cancel.waitForExistence(timeout: 60), "the second save dialog's Cancel")
            pause(2)
            cancel.tap()
            try waitFor("the second dialog cancelled", timeout: 30) { try logged("Cancelled saving") == cancelled + 2 }
            try waitFor("the dialog to close", timeout: 15) { try state()["presented"] as? String == "" }
            // The dialog's own view goes a moment after it says it closed; a tap before then is lost.
            pause(2)
        }

        try step("frames on the site's origin and on another origin cannot save a file: not their own download, not a "
            + "file they load into the page (target=_top) and not one they open in a new window") {
            let downloads = "Refused a download that a frame offered"
            let windows = "Refused a new window that a frame opened"
            let refusedDownloads = try logged(downloads)
            let refusedWindows = try logged(windows)
            let before = try reached().count
            func frameButtons(_ label: String) -> [XCUIElement] {
                let found = app.webViews.buttons.matching(NSPredicate(format: "label == %@", label))
                return (0..<found.count).map { found.element(boundBy: $0) }
            }
            let saves = frameButtons("Save from frame")
            let loads = frameButtons("Open file from frame")
            let opens = frameButtons("New window from frame")
            print("[mobile-qc] frame buttons found: \(saves.count) save, \(loads.count) load, \(opens.count) open")
            XCTAssertEqual([saves.count, loads.count, opens.count], [2, 2, 2])
            for (index, button) in (saves + loads + opens).enumerated() {
                try tapInPage(button, "\(button.label) \(index % 2 + 1)")
                pause(2)
            }
            // WebKit itself may stop the frame of another origin from loading the page or opening a window, so the
            // frame of the site's own origin must reach the app at least.
            try waitFor("the app to refuse them", timeout: 30) {
                try logged(downloads) - refusedDownloads >= saves.count + 1 && logged(windows) - refusedWindows >= 1
            }
            pause(3)
            let refused = try (logged(downloads) - refusedDownloads, logged(windows) - refusedWindows)
            print("[mobile-qc] the app refused \(refused.0) downloads and \(refused.1) new windows of the frames")
            XCTAssertEqual(try reached().count, before, "nothing from a frame reached the save dialog")
            XCTAssertEqual(try state()["presented"] as? String, "")
            XCTAssertTrue(try enginePage(site, path: "/"), "the page stayed where it was")
        }

        try step("the microphone is refused to an http page, and so are the camera and both together") {
            // WebKit asks the app only when the machine has such a device; without one the request ends first, with
            // NotFoundError, and the app's refusal cannot be seen.
            var answers: [String: String] = [:]
            for constraints in ["{ audio: true }", "{ video: true }", "{ audio: true, video: true }"] {
                let result = try js(
                    "return navigator.mediaDevices.getUserMedia(\(constraints)).then((stream) => { "
                        + "stream.getTracks().forEach((track) => track.stop()); return 'granted' }, (error) => error.name)"
                ) as? String ?? ""
                XCTAssertNotEqual(result, "granted", constraints)
                answers[constraints] = result
            }
            print("[mobile-qc] the http page's requests ended with: \(answers)")
            if answers["{ audio: true }"] == "NotAllowedError" {
                XCTAssertGreaterThanOrEqual(try logged("Refused the microphone to \(site)", exactly: true), 1)
            } else {
                print("[mobile-qc] no microphone in this simulator, so WebKit did not ask the app")
            }
        }

        try step("a data: address, saved this time in the save dialog") {
            try save("Save data", bytes: Data("data".utf8), save: true) { $0 == "mobile-qc-data.txt" }
        }
    }

    func test3ShareImage() throws {
        app.launch()
        try showConnectScreen()
        try typeAddress(site)
        try waitFor("the stand-in site") { try enginePage(site) }

        try step("the page shares an image, and Save Image asks for Photos with the app's reason") {
            app.webViews.buttons["Share image"].tap()
            let button = app.buttons["Save Image"]
            let cell = app.cells["Save Image"]
            try waitFor("the share sheet's Save Image") { button.exists || cell.exists }
            shot("13-share-sheet")
            (button.exists ? button : cell).tap()
            try allowPrompt(reason: "Save Image")
            try waitFor("the page to hear that the image was shared", timeout: 30) {
                try js("return document.getElementById('shared').textContent") as? String == "shared"
            }
        }
    }

    func test4CertificatesMicrophoneAndCrashes() throws {
        app.launch()
        try showConnectScreen()

        try step("an https address whose certificate the phone does not trust gives an error with the reason") {
            try typeAddress(untrusted)
            try waitFor("the error", timeout: 30) { try connectError().contains("certificate") }
            shot("14-untrusted-certificate")
        }

        try step("a page of an https Engine the phone trusts may use the microphone, after the system's prompt") {
            try typeAddress(trusted)
            try waitFor("the site and both frames' reports") {
                try enginePage(trusted) && js("return window.qcFrames.length") as? Int == 2
            }
            let frames = try js("return window.qcFrames") as? [[String: Any]] ?? []
            print("[mobile-qc] the frames found: \(frames)")
            for frame in frames { XCTAssertNotEqual(frame["microphone"] as? String, "granted") }
            try js(
                "window.qcMicrophone = ''; navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => { "
                    + "stream.getTracks().forEach((track) => track.stop()); window.qcMicrophone = 'granted' }, "
                    + "(error) => { window.qcMicrophone = error.name }); return true"
            )
            func answer() throws -> String { try js("return window.qcMicrophone") as? String ?? "" }
            try waitFor("the system's prompt or the page's answer") {
                try springboard.alerts.firstMatch.exists || !answer().isEmpty
            }
            if springboard.alerts.firstMatch.exists {
                shot("15-microphone-prompt")
                try allowPrompt(reason: "dictate a message")
                try waitFor("the page's answer", timeout: 30) { try !answer().isEmpty }
                XCTAssertEqual(try logged("Granted the microphone"), 1)
            } else {
                print("[mobile-qc] no prompt: the request ended before the app was asked (no microphone on this machine?)")
            }
            print("[mobile-qc] the page's microphone request ended with: \(try answer())")
            XCTAssertNotEqual(try answer(), "NotAllowedError")
            let both = try js(
                "return navigator.mediaDevices.getUserMedia({ audio: true, video: true }).then(() => 'granted', "
                    + "(error) => error.name)"
            )
            print("[mobile-qc] the page's request for the camera and microphone ended with: \(both ?? "")")
            XCTAssertNotEqual(both as? String, "granted")
            if frames.contains(where: { $0["microphone"] as? String == "NotAllowedError" }) {
                XCTAssertGreaterThanOrEqual(try logged("in a frame"), 1)
            }
        }

        try step("when iOS ends the page's process the app loads it again, and the third time shows the connect screen") {
            try killEnginePage()
            try waitFor("the page loaded again") {
                try logged("process ended (1 in") == 1 && enginePage(trusted)
            }
            try killEnginePage()
            try waitFor("the page loaded again") {
                try logged("process ended (2 in") == 1 && enginePage(trusted)
            }
            try killEnginePage()
            try waitFor("the connect screen with an error", timeout: 30) {
                try connectScreenReady() && connectError().contains("stopped")
            }
            XCTAssertEqual(try connectField(), trusted)
            shot("16-page-process-ended")
        }
    }

    func test5EngineHomeAndRotation() throws {
        let local = try setting("ENGINE_LOCAL")
        app.launch()
        try showConnectScreen()
        try homeAndRotation(local, prefix: "17")
    }

    /// An Engine whose proxy sends every page load without a session to a login page on another host, which can lead to a
    /// third one (mobile/scripts/sign-in-sites.mjs).
    func test6SignInOnAnotherSite() throws {
        let host = app.staticTexts["sign_in_bar_host"]
        let cancel = app.buttons["sign_in_bar_cancel"]
        let back = app.buttons["sign_in_bar_back"]
        let begun = "leads to a sign-in on another site"
        let secret = "mobile-qc-typed-secret"
        /// Waits for a page of the sign-in, and for the bar to name its host.
        func signInPage(_ site: String, _ path: String, named name: String) throws {
            try waitFor("the sign-in page \(site)\(path)") { try enginePage(site, path: path) }
            try waitFor("the bar with its host", timeout: 15) { host.exists && host.label == "Signing in at \(name)" }
        }
        func loginPage() throws { try signInPage(login, "/login", named: "localhost") }
        /// Waits for the Engine's page behind the login, with no bar over it.
        func engineBehindLogin() throws {
            try waitFor("the page behind the login") { try enginePage(gate, path: "/") }
            try waitFor("the bar to go", timeout: 15) { !host.exists && !cancel.exists }
            XCTAssertEqual(try state()["engineTop"] as? Double, 0, "the page has the whole screen")
            XCTAssertEqual(try state()["fraudWarning"] as? Bool, false, "no lookup may hold a file")
        }
        func logIn(_ to: String) throws {
            try js(
                "document.querySelector('[name=password]').value = \(quote(secret)); "
                    + "document.querySelector('button[value=\(to)]').click(); return true"
            )
        }
        func expire(_ how: String = "") throws {
            XCTAssertEqual(try http(Self.gatePort, "GET", "/qc/expire\(how)").0, 200)
        }
        /// The connect screen after Cancel, with the address in its open box.
        func cancelled() throws {
            try waitFor("the connect screen", timeout: 30) { try connectScreenReady() }
            XCTAssertEqual(try connectField(), gate)
            XCTAssertEqual(try connectView(), "box")
            XCTAssertFalse(host.exists, "no bar over the connect screen")
        }
        // The stand-in sites keep what an earlier run left them in.
        try expire()
        app.launch()
        try showConnectScreen()

        try step("an Engine whose proxy wants a sign-in on another site opens that site, below the app's bar") {
            try typeAddress(gate)
            try loginPage()
            XCTAssertEqual(app.state, .runningForeground, "the app is in front, not Safari")
            XCTAssertFalse(back.exists, "no way back on the first page")
            let now = try state()
            let safeTop = (now["safeArea"] as? [String: Any])?["top"] as? Double ?? 0
            let pageTop = now["engineTop"] as? Double ?? 0
            print("[mobile-qc] the page's top: \(pageTop), the safe area's: \(safeTop), Cancel's frame: \(cancel.frame)")
            XCTAssertGreaterThanOrEqual(Double(cancel.frame.minY), safeTop, "the bar keeps clear of the status bar")
            XCTAssertLessThanOrEqual(Double(cancel.frame.maxY), pageTop, "the page starts below the bar")
            XCTAssertGreaterThanOrEqual(cancel.frame.height, 44)
            XCTAssertEqual(now["fraudWarning"] as? Bool, true, "a page of a sign-in is another site's")
            shot("18-sign-in-bar")
        }

        try step("the sign-in page gets nothing of the app: no bridge, no permission, no file and no download") {
            XCTAssertEqual(
                try js("return typeof window.Capacitor + ' ' + typeof window.webkit + ' ' + typeof window.MarinaraAndroid")
                    as? String,
                "undefined undefined undefined"
            )
            XCTAssertEqual(try state()["engineUserScripts"] as? Int, 0)
            for (what, devices) in [("camera", "{ video: true }"), ("microphone", "{ audio: true }")] {
                let answer = try js(
                    "return navigator.mediaDevices.getUserMedia(\(devices)).then(() => 'granted', (error) => error.name)"
                ) as? String ?? ""
                print("[mobile-qc] the sign-in page's request for the \(what) ended with \(answer)")
                XCTAssertNotEqual(answer, "granted", what)
                if answer == "NotAllowedError" {
                    XCTAssertEqual(try logged("Refused the \(what) to \(login)", exactly: true), 1)
                }
            }
            // The app has no reason for the location in its Info.plist, so iOS asks nobody, and WebKit leaves the page waiting.
            let location = try js(
                "return Promise.race([new Promise((done) => navigator.geolocation.getCurrentPosition(() => done('granted'), "
                    + "(error) => done('refused ' + error.code))), new Promise((done) => setTimeout(done, 5000, 'no answer'))])"
            ) as? String ?? ""
            print("[mobile-qc] the sign-in page's request for the location ended with \(location)")
            XCTAssertTrue(["refused 1", "no answer"].contains(location), location)
            XCTAssertEqual(
                try js("return document.fullscreenEnabled || document.webkitFullscreenEnabled || false") as? Bool, false,
                "no page covers the bar"
            )
            // A video needs no such leave: WebKit shows it in a window of its own, which the app has it close.
            try js(
                """
                const canvas = document.createElement('canvas');
                setInterval(() => canvas.getContext('2d').fillRect(0, 0, 300, 150), 50);
                const video = document.createElement('video');
                video.id = 'video';
                video.muted = video.playsInline = true;
                video.srcObject = canvas.captureStream(10);
                document.body.append(video);
                video.play().catch(() => {});
                return true;
                """
            )
            try waitFor("the page's video", timeout: 30) {
                try js("return document.getElementById('video').readyState >= 2") as? Bool == true
            }
            // In a call of its own: WebKit wants a tap for this, and takes the driver's call for one for a short time.
            try js("document.getElementById('video').webkitEnterFullscreen(); return true")
            try waitFor("the app to close the video", timeout: 30) {
                try logged("Closed a video that covered a sign-in's bar") > 0
                    && js("return document.getElementById('video').webkitDisplayingFullscreen") as? Bool == false
                    && cancel.isHittable
            }
            try js("document.getElementById('video').remove(); return true")
            if #available(iOS 18.4, *) {
                app.webViews.buttons["Picture"].tap()
                try waitFor("the app to refuse the file field", timeout: 15) {
                    try logged("Refused a file field during a sign-in") == 1
                }
            }
            app.webViews.links["File"].tap()
            try waitFor("the app to refuse the file", timeout: 15) {
                try logged("Refused a download during a sign-in") == 1
            }
            try js(
                "const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['sign-in'])); "
                    + "link.download = 'mobile-qc-sign-in.txt'; document.body.append(link); link.click(); return true"
            )
            try waitFor("the app to refuse the blob", timeout: 15) {
                try logged("Refused a download that a frame offered") == 1
            }
            try js("location.href = 'marinara-engine-app:change'; return true")
            try waitFor("the app to refuse the connect screen", timeout: 15) {
                try logged("Refused to show the connect screen") == 1
            }
            XCTAssertEqual((try state()["reached"] as? [Any])?.count, 0)
            XCTAssertEqual(try state()["presented"] as? String, "")
            XCTAssertTrue(try enginePage(login, path: "/login"))
        }

        try step("Cancel shows the connect screen, with the address in its open box") {
            try markConnectPage()
            cancel.tap()
            try cancelled()
        }

        try step("Back on a later page of the sign-in goes to the page before, and a new window opens in place") {
            app.webViews.buttons["Connect"].tap()
            try loginPage()
            app.webViews.links["Help"].tap()
            try signInPage(login, "/help", named: "localhost")
            shot("19-sign-in-second-page")
            back.tap()
            try loginPage()
            XCTAssertFalse(back.exists, "no way back on the first page")
            app.webViews.links["New window"].tap()
            try signInPage(provider, "/consent", named: "::1")
            back.tap()
            try loginPage()
        }

        try step("the sign-in goes on at a third site, and ends on the Engine's page without the bar") {
            try logIn("provider")
            try signInPage(provider, "/consent", named: "::1")
            shot("20-sign-in-third-site")
            app.webViews.buttons["Allow"].tap()
            try engineBehindLogin()
            shot("21-signed-in-elsewhere")
        }

        try step("a link and a script on the Engine's page still send another site to Safari, and history does not lead "
            + "into the sign-in") {
            let before = try logged(begun)
            for leave in ["", "location.href = 'https://example.com/'; return true"] {
                if leave.isEmpty { app.webViews.links["Another site"].tap() } else { try js(leave) }
                // On a busy simulator XCTest reported the app in the background 37 seconds after the request to open Safari.
                try waitFor("the app to leave the screen", timeout: 60) { app.state != .runningForeground }
                XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 30), "Safari in front")
                comeBack()
                XCTAssertTrue(try enginePage(gate, path: "/"))
            }
            try js("history.back(); return true")
            pause(3)
            XCTAssertEqual(app.state, .runningForeground)
            XCTAssertTrue(try enginePage(gate, path: "/"))
            XCTAssertEqual(try logged(begun), before)
        }

        try step("a relaunch opens the Engine without a new sign-in while the proxy's session lasts") {
            try relaunchToEngine("the page behind the login") { try enginePage(gate, path: "/") }
            try engineBehindLogin()
            XCTAssertEqual(try logged(begun), 0)
        }

        try step("once the session has expired, a request of the page's fails, and the next page load leads to the sign-in") {
            try expire()
            let answer = try js("return fetch('/api/chats').then((answer) => String(answer.status), (error) => error.name)")
            XCTAssertEqual(answer as? String, "TypeError")
            XCTAssertTrue(try enginePage(gate, path: "/"), "the page stays")
            XCTAssertFalse(host.exists)
            try js("location.reload(); return true")
            try loginPage()
            XCTAssertFalse(back.exists, "the Engine's page before the sign-in is no way back")
            try logIn("engine")
            try engineBehindLogin()
        }

        try step("so does a relaunch, and a sign-in that leads back to a file ends on the Engine's first page") {
            try expire()
            try relaunchToEngine("the login page") { try enginePage(login, path: "/login") }
            try loginPage()
            try logIn("engine")
            try engineBehindLogin()
            try expire()
            try js("location.href = '/api/file'; return true")
            try loginPage()
            try logIn("engine")
            try engineBehindLogin()
            XCTAssertEqual((try state()["reached"] as? [Any])?.count, 0)
        }

        try step("a login page that still knows the person sends them back at once: the page loads, and so does a file") {
            let ended = "The sign-in on another site is over"
            try expire("?remembers")
            var before = try logged(ended)
            try js("location.reload(); return true")
            try waitFor("the sign-in to end by itself", timeout: 30) { try logged(ended) > before }
            try engineBehindLogin()
            try expire("?remembers")
            before = try logged(ended)
            try js("location.href = '/api/file'; return true")
            try waitFor("the file in the save dialog") {
                let now = try state()
                return (now["reached"] as? [[String: Any]])?.last?["name"] as? String == "mobile-qc-after-sign-in.zip"
                    && now["presented"] as? String == "UIDocumentPickerViewController"
            }
            XCTAssertEqual(try logged(ended), before + 1)
            if #available(iOS 27, *) {
                XCTAssertEqual(try logged("Started the returning Engine request in a fresh navigation"), 1)
            }
            XCTAssertEqual(try logged("WebKit handed the download to the app"), 1)
            XCTAssertEqual((try state()["reached"] as? [Any])?.count, 1)
            // Files can open in On My iPhone with Browse and Save in the toolbar but no Cancel.
            let dismiss = app.buttons["Cancel"]
            let browse = app.buttons["BackButton"]
            try waitFor("the save dialog's controls", timeout: 60) {
                dismiss.exists || (browse.exists && browse.label == "Browse" && app.buttons["DOCPicker.actionButton"].exists)
            }
            pause(2)
            if !dismiss.exists {
                print("[mobile-qc] returning to Browse for the save dialog's Cancel")
                browse.tap()
            }
            try tap(dismiss, until: "the file save cancelled", timeout: 60) {
                try logged("Cancelled saving mobile-qc-after-sign-in.zip") == 1
            }
            try waitFor("the dialog to close", timeout: 30) { try state()["presented"] as? String == "" }
            pause(2)
            try engineBehindLogin()
        }

        try step("a login page that does not load, and one that leaves https, bring the connect screen back, which says so") {
            try expire("?lost")
            try markConnectPage()
            try js("location.reload(); return true")
            try waitFor("the connect screen", timeout: 30) { try connectScreenReady() }
            let errorLost = try connectError()
            XCTAssertTrue(errorLost.hasPrefix("The sign-in page did not load"), errorLost)
            try typeAddress(trusted)
            try waitFor("the https site") { try enginePage(trusted) }
            try markConnectPage()
            try js("location.href = '/qc/insecure'; return true")
            try waitFor("the connect screen", timeout: 30) { try connectScreenReady() }
            let errorInsecure = try connectError()
            XCTAssertTrue(errorInsecure.hasPrefix("The sign-in left https://"), errorInsecure)
            XCTAssertFalse(host.exists)
        }

        try step("nothing of a sign-in is in the app's log") {
            let lines = (try state()["lines"] as? [String] ?? []).joined(separator: "\n")
            XCTAssertTrue(lines.contains(begun))
            for text in [secret, "/login", "/callback", "qc_session"] { XCTAssertFalse(lines.contains(text), text) }
        }
    }
}

/// The iPad check: connect, the Engine's Home, and both orientations.
final class IPadTests: QCTestCase {
    func testConnectAndHome() throws {
        let local = try setting("ENGINE_LOCAL")
        app.launch()
        try step("first launch shows the connect screen") {
            try waitFor("the connect screen") { try connectScreenReady() }
            XCTAssertEqual(try connectView(), "start")
            shot("ipad-1-connect-screen")
            try checkNothingScrolls("on an iPad")
        }
        try homeAndRotation(local, prefix: "ipad-2")
    }
}

extension QCTestCase {
    /// Connects to the Engine at an address that needs no login, then checks Home and the safe areas both ways round.
    func homeAndRotation(_ engine: String, prefix: String) throws {
        try step("connecting to \(engine), which needs no login, and seeing the Engine's Home") {
            try typeAddress(engine)
            // The app gives an Engine 8 seconds to answer. The first request of a simulator that has just started for the
            // first time can take longer on a busy runner, and then the screen says so and offers "Try again".
            var tries = 1
            try waitFor("the Engine's Home", timeout: 180) {
                if try engineHomeLoaded(engine) { return true }
                if tries < 4, try connectError().contains("did not answer in time") {
                    print("[mobile-qc] the Engine did not answer in time (try \(tries)), so the test tries again")
                    tries += 1
                    try typeAddress(engine)
                }
                return false
            }
            try checkUserAgent()
            pause(3)
            shot("\(prefix)-engine-home")
            let insets = try pageInsets()
            print("[mobile-qc] the page's safe area, portrait: \(insets)")
            if UIDevice.current.userInterfaceIdiom == .pad {
                // On an iPad the page starts below the status bar (EngineViewController.loadView).
                let now = try state()
                let top = (now["safeArea"] as? [String: Any])?["top"] as? Double ?? 0
                print("[mobile-qc] the page's top: \(now["engineTop"] ?? ""), the safe area's: \(top)")
                XCTAssertGreaterThan(top, 0)
                XCTAssertEqual(now["engineTop"] as? Double, top, "the page starts below the status bar")
                XCTAssertEqual(insets["top"], 0)
            } else {
                XCTAssertGreaterThan(insets["top"] ?? 0, 0, "the page draws under the status bar and keeps clear of it")
            }
        }
        try step("a page that filled the screen is back in its place, at its size, once it leaves that") {
            let before = try state()
            let size = before["engineSize"] as? [String: Double]
            XCTAssertGreaterThan(size?["height"] ?? 0, 0)
            try js("document.documentElement.requestFullscreen(); return true")
            try waitFor("the page to fill the screen", timeout: 30) { try state()["engineFullscreen"] as? String == "yes" }
            try js("document.exitFullscreen(); return true")
            try waitFor("the page to leave the full screen", timeout: 30) { try state()["engineFullscreen"] as? String == "no" }
            pause(1)
            shot("\(prefix)-engine-home-after-full-screen")
            let after = try state()
            XCTAssertEqual(after["engineSize"] as? [String: Double], size)
            XCTAssertEqual(after["engineTop"] as? Double, before["engineTop"] as? Double)
        }
        try step("in landscape the page fills the screen and gets the sides' safe areas") {
            XCUIDevice.shared.orientation = .landscapeLeft
            try waitFor("the page in landscape", timeout: 15) {
                let insets = try pageInsets()
                return (insets["width"] ?? 0) > (insets["height"] ?? 0)
            }
            pause(2)
            let insets = try pageInsets()
            print("[mobile-qc] the page's safe area, landscape: \(insets)")
            if UIDevice.current.userInterfaceIdiom == .phone {
                XCTAssertGreaterThan(max(insets["left"] ?? 0, insets["right"] ?? 0), 0, "the sides' safe areas")
            }
            // Behind the news window Home can still be loading here, on a slow simulator.
            try waitFor("the Engine's Home in landscape") { try engineHomeLoaded(engine) }
            shot("\(prefix)-engine-home-landscape")
            XCUIDevice.shared.orientation = .portrait
            try waitFor("the page in portrait", timeout: 15) {
                let insets = try pageInsets()
                return (insets["width"] ?? 0) < (insets["height"] ?? 0)
            }
        }
    }
}
