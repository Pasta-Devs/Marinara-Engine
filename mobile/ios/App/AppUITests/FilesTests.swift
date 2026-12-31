import Foundation
import XCTest

/// Files, the voice and the notifications of a person who uses the Engine on this phone (#11270), in the client's own pages
/// and the system's own dialogs: what goes out through the save dialog comes back in through the file picker, a picture
/// comes from Photos and goes to the share sheet, dictation writes a message, and a reply that is ready says so.
/// mobile/scripts/ios-interface.mjs compares what a save holds byte for byte. Each test starts with an app that was never
/// opened, or that has this phone's Engine open.
final class FilesTests: QCTestCase {
    /// Of this run, since a file of the same name in Files makes the save dialog ask.
    private let ada = "Ada \(Int.random(in: 1000...9999))"

    func testFilesInAndOut() throws {
        try openThisPhone()
        let adaId = try make("/api/characters", ["data": ["name": ada, "description": "Counts things."]])
        let bookId = try make("/api/lorebooks", ["name": "\(ada) book"])
        let chatId = try makeChat(with: adaId)
        try make("/api/chats/\(chatId)/messages", ["role": "user", "content": "One, two"])
        try reload()

        try step("a character card goes out as a picture and comes back in") {
            try openPanel("Characters")
            try export("Characters", as: "Compatible PNG card")
            try save("\(ada).png", shotName: "files-1-save-card")
            try api("DELETE", "/api/characters/\(adaId)")
            try click("Import / Export characters", "Import\n")
            try pick("\(ada), png", with: "click to browse", several: true, shotName: "files-2-pick-card")
            try waitForOne("/api/characters")
            try click("Close")
        }

        try step("a lorebook goes out as JSON and comes back in") {
            try openPanel("Lorebooks")
            try export("Lorebooks", as: "Marinara native")
            let name = try save(ada)
            try api("DELETE", "/api/lorebooks/\(bookId)")
            try click("Import / Export lorebooks", "Import\n")
            try pick(name, with: "click to browse", several: true)
            try waitForOne("/api/lorebooks")
            try click("Close")
        }

        // iOS has no type for .jsonl and greyed such a file out.
        try step("a chat goes out as JSON lines and comes back in") {
            try saveLink("/api/chats/\(chatId)/export?format=jsonl", as: "\(ada).jsonl")
            try save("\(ada).jsonl")
            try api("DELETE", "/api/chats/\(chatId)")
            try openPanel("Chats")
            try click("Import / Export chats", "Import\n")
            try pick("\(ada).jsonl, jsonl", with: "click to browse", several: true)
            try waitForOne("/api/chats")
            try click("Close")
        }

        try step("a save that is cancelled leaves nothing behind") {
            try saveLink("/api/characters", as: "\(ada) cancelled.json")
            try waitForSave("\(ada) cancelled.json")
            try tap(app.buttons["Cancel"].firstMatch, until: "the dialog cancelled") {
                try logged("Cancelled saving \(ada) cancelled.json") == 1
            }
            try waitForNoCopies("Saves/")
        }

        try step("a relaunch deletes WebKit's copies of what was picked") {
            print("[mobile-qc] WebKit keeps \(try copies(""))")
            XCTAssertFalse(try copies("WKFileUploadPanel").isEmpty, "WebKit still keeps its copies, which deleteLeftovers is for")
            relaunch()
            try waitFor("the app again") { try state()["front"] as? String == "engine" }
            XCTAssertEqual(try copies("WKFile"), [:])
            XCTAssertEqual(try copies("Saves/"), [:])
        }
    }

    /// A profile too large for JSON goes out as a ZIP and comes back in. PROFILE_MIB sets its size: 200 takes a Mac a
    /// minute, and CI's 12 is over the size that the app's core puts in a JSON.
    func testAProfile() throws {
        let mebibytes = Int(ProcessInfo.processInfo.environment["PROFILE_MIB"] ?? "") ?? 12
        try openThisPhone()
        try addTracks(mebibytes)
        try step("a profile of \(mebibytes) MiB goes out") {
            try openPanel("Settings")
            try click("Data", "Backup & restore", "Export profile")
            try click("Marinara native")
            try click("Export ZIP")
            let started = Date()
            let name = try save("marinara-profile")
            print("[mobile-qc] the profile went out as \(name) in \(Date().timeIntervalSince(started)) s")
        }
        try step("and comes back in") {
            try pick("marinara-profile", with: "Import profile")
            let started = Date()
            // The dialog's, not the panel's "Import profile".
            try waitFor("the question", timeout: 180) {
                try js("""
                    const one = [...document.querySelectorAll("[role=dialog] button")].find((one) => one.innerText === "Import");
                    one?.click();
                    return Boolean(one);
                    """) as? Bool == true
            }
            let asked = Date()
            try waitFor("the profile in", timeout: 600) {
                try js("return document.body.innerText.includes('Profile import complete')") as? Bool == true
            }
            print("[mobile-qc] the core had the profile after \(asked.timeIntervalSince(started)) s "
                + "and imported it in \(Date().timeIntervalSince(asked)) s")
        }
    }

    /// Sounds in the Engine's library, of bytes that a ZIP cannot make smaller, 4 MiB each.
    private func addTracks(_ mebibytes: Int) throws {
        for index in 0..<(mebibytes + 3) / 4 {
            try js("""
                const noise = Array.from({ length: 64 }, () => crypto.getRandomValues(new Uint8Array(65536)));
                const form = new FormData();
                form.append("category", "sfx");
                form.append("subcategory", "qc");
                form.append("file", new File(noise, "noise-\(index).mp3", { type: "audio/mpeg" }));
                const answer = await fetch("/api/game-assets/upload", { method: "POST", body: form, headers: { "x-marinara-csrf": "1" } });
                if (!answer.ok) throw new Error(answer.status + await answer.text());
                return true;
                """)
        }
    }

    func testPictures() throws {
        try openThisPhone()
        let adaId = try make("/api/characters", ["data": ["name": ada, "description": "Counts things."]])
        try js("""
            const picture = new OffscreenCanvas(64, 64);
            picture.getContext("2d").fillRect(0, 0, 32, 64);
            const form = new FormData();
            form.append("file", new File([await picture.convertToBlob()], "ada.png", { type: "image/png" }));
            const answer = await fetch("/api/characters/\(adaId)/gallery/upload", { method: "POST", body: form, headers: { "x-marinara-csrf": "1" } });
            if (!answer.ok) throw new Error(answer.status + await answer.text());
            return true;
            """)
        try reload()
        try openPanel("Characters")
        try clickFirst("[data-drag-kind=\"character\"]", with: ada)

        let avatar = app.webViews.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'upload avatar'")).firstMatch
        try waitToTap(avatar, "Upload avatar")
        let photoLibrary = app.collectionViews.buttons["Photo Library"].firstMatch
        try step("an avatar's menu opens, and its camera closes again where there is one") {
            try tapInPage(avatar, "Upload avatar")
            XCTAssertTrue(photoLibrary.waitForExistence(timeout: 30), "the avatar's menu")
            let takePhoto = app.collectionViews.buttons["Take Photo"].firstMatch
            // iOS leaves the entry out on a Mac without a camera, such as GitHub's.
            guard takePhoto.exists else { return print("[mobile-qc] no camera on this Mac, so none in the menu") }
            takePhoto.tap()
            // The simulator's camera has no picture, and iOS asks for nothing.
            let dismiss = app.buttons["DismissButton"].firstMatch
            XCTAssertTrue(dismiss.waitForExistence(timeout: 30), "the camera's way back")
            shot("files-3-camera")
            dismiss.tap()
            try waitFor("the camera to close", timeout: 15) { try dialog() == "" && !dismiss.exists }
            try tapInPage(avatar, "Upload avatar")
            XCTAssertTrue(photoLibrary.waitForExistence(timeout: 30), "the avatar's menu again")
        }

        try step("an avatar comes from Photos") {
            photoLibrary.tap()
            let photo = app.images.matching(NSPredicate(format: "label BEGINSWITH 'Photo'")).firstMatch
            XCTAssertTrue(photo.waitForExistence(timeout: 60), "a photo of the simulator's library")
            // Not "Add": the page under the picker has a button of that name.
            let done = app.buttons["Done"].firstMatch
            // On a slow simulator the picker shows its photos before it takes a tap, and Done comes only with a chosen one.
            for attempt in 1...3 where !done.exists {
                photo.tap()
                if !done.waitForExistence(timeout: 30) { print("[mobile-qc] tap \(attempt) chose no photo") }
            }
            XCTAssertTrue(done.exists, "the picker's Done")
            done.tap()
            try waitFor("the avatar") {
                let one = try api("GET", "/api/characters/\(adaId)") as? [String: Any]
                return !(one?["avatarPath"] as? String ?? "").isEmpty
            }
        }

        try step("a picture of the gallery goes to the share sheet, and closing it leaves nothing behind") {
            try click("Gallery")
            try clickFirst("button:has(img[src*='/gallery/'])")
            let download = app.webViews.buttons["Download image"].firstMatch
            try tapInPage(download, "Download image")
            let saveImage = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'Save Image'")).firstMatch
            XCTAssertTrue(saveImage.waitForExistence(timeout: 60), "the share sheet's Save Image")
            shot("files-4-share-sheet")
            print("[mobile-qc] WebKit shares \(try copies("WKFileShare"))")
            // The sheet has no button to close it: a tap beside it does.
            app.coordinate(withNormalizedOffset: CGVector(dx: 0.02, dy: 0.5)).tap()
            try waitFor("the share sheet to close", timeout: 30) { try dialog() == "" }
            try waitForNoCopies("WKFileShare")
        }
    }

    /// A reply that is ready while the app is off the screen (ReplyNotifications.swift), and iOS's question before the
    /// first. ThisPhoneTests answers that with a no.
    func testNotifications() throws {
        try openThisPhone()
        let port = try host("/qc/provider")["port"] ?? 0
        let connectionId = try make("/api/connections", [
            "name": "QC provider", "provider": "custom", "baseUrl": "http://127.0.0.1:\(port)/v1", "apiKey": "qc-not-a-key",
            "model": "qc-model",
        ])
        let adaId = try make("/api/characters", ["data": ["name": ada, "description": "Counts things."]])
        let chatId = try make("/api/chats", [
            "name": "\(ada) chat", "mode": "roleplay", "characterIds": [adaId], "connectionId": connectionId,
        ])
        let line = "Open Marinara to read it."
        let ready = ["id": "reply marinara-chat-\(chatId)", "title": "New message from \(ada)", "body": line]

        try step("the client's switch has iOS ask, and nothing before it does") {
            try openReplySwitch()
            XCTAssertEqual(try replySwitch(), "off default")
            XCTAssertFalse(springboard.alerts.firstMatch.exists)
            try tapReplySwitch()
            try waitFor("iOS's question") { springboard.alerts.firstMatch.exists }
            shot("files-5-notifications-question")
            try allowPrompt(reason: "Would Like to Send You Notifications")
            XCTAssertEqual(try replySwitch(after: "Notifications are on for generation completions."), "on granted")
            shot("files-5-notifications-switch")
            try click("Close panel")
            // The client saves its settings a moment later.
            pause(3)
        }

        // As its page goes, the client writes down the chat that it shows, which may be one of another test's.
        try click("Home")
        pause(1)
        try js("localStorage.setItem('marinara-active-chat-id', \(quote(chatId))); return true")
        try reload()
        try js("""
            window.qcReplies = 0;
            addEventListener("marinara:generation-complete", () => (qcReplies += 1));
            const look = () => document.visibilityState + (document.hasFocus() ? ", with the focus" : ", without the focus");
            window.qcLooks = [look()];
            setInterval(() => { if (qcLooks.at(-1) !== look()) qcLooks.push(look()); }, 200);
            return true;
            """)

        try step("with the app in front there is none, also when the page asks for one") {
            try send("in front [for 2]")
            try waitFor("the reply") { try js("return qcReplies") as? Int == 1 }
            try js("MarinaraAndroid.showNotification('In front', 'line', 'qc-front'); return true")
            pause(2)
            XCTAssertEqual(try notifications(), [])
        }

        // iOS gives an app off the screen the processor time that nothing else wants, for half a minute. On a machine that
        // has none to spare the reply ends after the return, and then the test leaves again. When this machine had none in
        // any of the leaves, the test says so instead of failing, as ios-interface.mjs does.
        try step("a reply that ends behind Home shows one, and a tap on it opens the app where it was") {
            let banner = springboard.descendants(matching: .any)
                .matching(NSPredicate(format: "label CONTAINS %@ AND label CONTAINS %@", ready["title"] ?? "", line)).firstMatch
            var replies = 1
            var shown: [[String: String]] = []
            var spare = 0.0
            while replies < 4, shown.isEmpty {
                try send("behind Home [for 6]")
                replies += 1
                spare = max(spare, try idle {
                    XCUIDevice.shared.press(.home)
                    let end = Date().addingTimeInterval(28)
                    while Date() < end, shown.isEmpty {
                        pause(0.5)
                        shown = (try? notifications()) ?? []
                    }
                })
                // The driver answers until iOS stops the app, a few seconds after its work is done.
                if !shown.isEmpty { break }
                app.activate()
                try waitFor("the reply") { try js("return qcReplies") as? Int == replies }
                print("[mobile-qc] left again: no notification came, and the page looked like \(try js("return qcLooks.join('; ')") ?? "")")
            }
            if shown.isEmpty, spare < 10 {
                return print("[mobile-qc] not shown, as this machine left the app no processor time: \(spare)% was idle")
            }
            XCTAssertEqual(shown, [ready])
            XCTAssertTrue(banner.waitForExistence(timeout: 5), "the notification on the screen")
            shot("files-6-notification")
            print("[mobile-qc] iOS shows: \(banner.label)")
            banner.tap()
            XCTAssertTrue(app.wait(for: .runningForeground, timeout: 30), "the app after a tap on it")
            XCTAssertEqual(try js("return qcReplies") as? Int, replies, "the page is where it was")
            try waitFor("iOS to take the notification away", timeout: 15) { try notifications().isEmpty }
        }

        // The page asks for more than the app gives: a text of its own, a long title over two lines, one tag three times,
        // and more than ten notifications in a minute.
        try step("the app takes a title and a tag from the page, and a few a minute") {
            try js("""
                addEventListener("visibilitychange", () => {
                  for (let index = 0; index < 20; index += 1) {
                    const title = "Two\\nlines\\u202e" + "x".repeat(200);
                    MarinaraAndroid.showNotification(title, "What the message says", "qc-" + Math.max(index, 2));
                  }
                }, { once: true });
                return true;
                """)
            let spare = try idle {
                XCUIDevice.shared.press(.home)
                pause(8)
            }
            app.activate()
            XCTAssertTrue(app.wait(for: .runningForeground, timeout: 30))
            let shown = try notifications()
            print("[mobile-qc] iOS holds \(shown.map { $0["id"] ?? "" }), and \(spare)% of this machine was idle")
            print("[mobile-qc] the page looked like \(try js("return qcLooks.join('; ')") ?? "")")
            if shown.isEmpty, spare < 10 { return }
            XCTAssertEqual(shown.filter { $0["id"] == "reply qc-2" }.map { $0["title"] },
                           [String(("Two lines " + String(repeating: "x", count: 200)).prefix(100))])
            XCTAssertTrue((3...8).contains(shown.count), "a few of twenty: \(shown.count)")
            XCTAssertEqual(Set(shown.map { $0["body"] }), [line], "the app writes the line itself")
        }
    }

    /// Sends a message in the open chat, once the page's provider has the call for the reply.
    private func send(_ text: String) throws {
        let calls = try host("/qc/provider")["calls"] as? Int ?? 0
        try waitFor("the message box") {
            try uncover()
            return try js("""
                const box = document.querySelector("textarea.mari-chat-input-textarea");
                if (!box?.checkVisibility()) return false;
                Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(box, \(quote(text)));
                box.dispatchEvent(new Event("input", { bubbles: true }));
                return true;
                """) as? Bool == true
        }
        try click("Send")
        try waitFor("the provider's call", timeout: 30) { try host("/qc/provider")["calls"] as? Int ?? 0 > calls }
    }

    /// The simulator's WebKit has a stand-in for speech recognition, which hears "Test" once the microphone gives sound.
    func testDictation() throws {
        try openThisPhone()
        let adaId = try make("/api/characters", ["data": ["name": ada, "description": "Counts things."]])
        let chatId = try makeChat(with: adaId)
        try openPanel("Settings")
        try click("General")
        try waitFor("the switch for dictation") {
            _ = try js("document.querySelector('#settings-topic-input-editing')?.click(); return true")
            pause(1)
            return try js("""
                const one = document.querySelector("#settings-control-speech-to-text [role=switch]");
                if (one?.getAttribute("aria-checked") !== "true") one?.click();
                return one?.getAttribute("aria-checked") === "true";
                """) as? Bool == true
        }
        // The client saves its settings a moment later.
        pause(3)
        try js("localStorage.setItem('marinara-active-chat-id', \(quote(chatId))); return true")
        try reload()
        pause(2)
        _ = try clickOne("Close panel")
        XCTAssertEqual(try js("return navigator.audioSession.type") as? String, "ambient", "the session of the game sounds")
        // Every session the page has from here on, since the stand-in hears its word within a moment.
        try js("""
            window.qcSessions = [];
            const start = webkitSpeechRecognition.prototype.start;
            webkitSpeechRecognition.prototype.start = function () {
              for (const type of ["audiostart", "error", "end"])
                this.addEventListener(type, (event) => qcSessions.push(`${type} ${event.error ?? navigator.audioSession.type}`));
              return start.call(this);
            };
            return true;
            """)
        let mic = named("Dictate message")
        try waitToTap(mic, "Dictate message")
        try step("dictation gets the microphone while the page plays game sounds, and they get their session back") {
            try tapInPage(mic, "Dictate message")
            try allowPrompt(reason: "when you dictate a message")
            try waitFor("the dictated word in the message box") {
                try js("return [...document.querySelectorAll('textarea')].some((one) => one.value.includes('Test'))") as? Bool == true
            }
            let sessions = try js("return qcSessions.join()") as? String ?? ""
            print("[mobile-qc] the dictation's sessions: \(sessions)")
            XCTAssertTrue(sessions.hasPrefix("audiostart auto,end"), sessions)
            try waitFor("the session of the game sounds") { try js("return navigator.audioSession.type") as? String == "ambient" }
        }
    }

    // MARK: The client

    private func openThisPhone() throws {
        app.launch()
        try waitFor("the choice or this phone's Engine", timeout: 120) {
            try state()["front"] as? String == "engine" || startButton.exists
        }
        if startButton.exists {
            startButton.tap()
            try waitForPhoneHome()
            skipTutorial()
        } else {
            try waitForInterface()
        }
    }

    /// Waits until something of the page can be tapped and still can a second later: the client's note and its help come a
    /// moment after a chat does.
    private func waitToTap(_ target: XCUIElement, _ name: String) throws {
        try waitFor("the client's \(name)") {
            try uncover()
            guard target.isHittable else { return false }
            pause(1)
            return target.isHittable
        }
    }

    /// Clicks the first thing that a selector finds and that shows this text.
    private func clickFirst(_ selector: String, with text: String = "") throws {
        try waitFor("something to click at \(selector)") {
            try js("""
                const one = [...document.querySelectorAll(\(quote(selector)))].find((one) => one.textContent.includes(\(quote(text))));
                one?.click();
                return Boolean(one);
                """) as? Bool == true
        }
    }

    /// Exports this run's own from what a panel of the client lists.
    private func export(_ what: String, as format: String) throws {
        try click("Import / Export \(what.lowercased())", "Export\n")
        try waitFor("the list of \(what) to choose from") {
            try js("""
                const one = [...document.querySelectorAll("[role=dialog] :is(button, label, [aria-pressed], [aria-checked])")].findLast((one) =>
                  (one.getAttribute("aria-label") ?? one.textContent).includes(\(quote(ada))));
                one?.click();
                return Boolean(one);
                """) as? Bool == true
        }
        try click("Export (1)", format)
    }

    /// Clicks a link with a download name, as the client does for a background or a sound (clickDownloadLink in
    /// lib/file-download.ts).
    private func saveLink(_ address: String, as name: String) throws {
        try js("""
            const link = Object.assign(document.createElement("a"), { href: \(quote(address)), download: \(quote(name)), target: "_blank", rel: "noopener" });
            document.body.append(link);
            link.click();
            link.remove();
            return true;
            """)
    }

    /// A chat, and one more beside it: over a person's only chat the client opens its help.
    private func makeChat(with characterId: String) throws -> String {
        try make("/api/chats", ["name": "Another chat", "mode": "roleplay", "characterIds": [characterId]])
        return try make("/api/chats", ["name": "\(ada) chat", "mode": "roleplay", "characterIds": [characterId]])
    }

    /// Waits until something of this run's name is in a list of the Engine's.
    private func waitForOne(_ path: String) throws {
        try waitFor("what was picked in \(path)") {
            (try js("return await (await fetch(\(quote(path)))).text()") as? String)?.contains(ada) == true
        }
    }

    // MARK: The system's dialogs

    private func dialog() throws -> String { try state()["presented"] as? String ?? "" }

    /// The files in the app's temporary folder whose place begins with this, with their sizes.
    private func copies(_ beginning: String) throws -> [String: Int] {
        (try state()["temporary"] as? [String: Int] ?? [:]).filter { $0.key.hasPrefix(beginning) }
    }

    private func waitForNoCopies(_ beginning: String) throws {
        try waitFor("the app to delete its copies in \(beginning)", timeout: 15) { try copies(beginning).isEmpty }
    }

    /// Waits until the save dialog can be used, with a file whose name begins with this, and answers the whole name.
    @discardableResult
    private func waitForSave(_ beginning: String) throws -> String {
        var file: [String: Any] = [:]
        try waitFor("the save dialog for \(beginning)", timeout: 180) {
            let now = try state()
            file = (now["reached"] as? [[String: Any]])?.last ?? [:]
            return (file["name"] as? String)?.hasPrefix(beginning) == true
                && now["presented"] as? String == "UIDocumentPickerViewController"
        }
        print("[mobile-qc] the save dialog offers \(file["name"] ?? "") of \(file["size"] ?? 0) bytes")
        // The dialog is there and has no Save yet: it says "Loading" until the system has the list of files on this phone.
        // For the first save of a simulator that took GitHub's Macs 15 to 32 seconds, and once more than 60.
        XCTAssertTrue(app.buttons["DOCPicker.actionButton"].waitForExistence(timeout: 180), "the save dialog's Save")
        pause(2)
        return file["name"] as? String ?? ""
    }

    /// Saves the file that the save dialog offers on this phone, and checks that the app keeps no copy.
    @discardableResult
    private func save(_ beginning: String, shotName: String? = nil) throws -> String {
        let name = try waitForSave(beginning)
        if let shotName { shot(shotName) }
        // A profile's name is always the same, and an earlier run may have saved one here.
        let replace = app.alerts.buttons["Replace"].firstMatch
        // GitHub's Macs took up to 23 seconds from the tap to the closed dialog. A second tap in that time finds the button
        // gone, which XCTest counts as a failure.
        try tap(
            app.buttons["DOCPicker.actionButton"], until: "\(name) saved", timeout: 120, again: 30, confirmation: replace
        ) {
            try logged("Saved \(name)") > 0
        }
        try waitFor("the dialog to close", timeout: 15) { try dialog() == "" }
        try waitForNoCopies("Saves/")
        // The dialog's own view goes a moment after it says it closed; a tap before then is lost.
        pause(2)
        return name
    }

    /// Opens a file input of the client by a tap on its button, and picks a file by the beginning of its name in Files.
    private func pick(_ file: String, with button: String, several: Bool = false, shotName: String? = nil) throws {
        let opener = app.webViews.buttons.matching(NSPredicate(format: "label CONTAINS %@", button)).firstMatch
        XCTAssertTrue(opener.waitForExistence(timeout: 15), "the client's button \(button)")
        // A dialog's own footer can lie over the button, and XCTest does not scroll to what it finds covered.
        try js("""
            [...document.querySelectorAll("button, [role=button]")].findLast((one) => one.checkVisibility() &&
              (one.getAttribute("aria-label") ?? one.innerText).includes(\(quote(button))))?.scrollIntoView({ block: "center" });
            return true;
            """)
        try tapInPage(opener, button)
        // iOS asks where a picture comes from first.
        let files = app.collectionViews.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Choose File'")).firstMatch
        let cell = app.cells.matching(NSPredicate(format: "identifier BEGINSWITH %@", file)).firstMatch
        try waitFor("the file picker") {
            if files.exists { files.tap() }
            return cell.exists
        }
        pause(1)
        if let shotName { shot(shotName) }
        XCTAssertTrue(cell.isEnabled, "\(file) can be picked")
        if several {
            let open = app.buttons["Open"].firstMatch
            // The picker can open without its selection turned on. The tap then picks the file and closes the picker.
            try tap(cell, until: "\(file) selected or picked") { try dialog() == "" || (cell.exists && cell.isSelected) }
            if try dialog() != "" {
                try tap(open, until: "the file picker to close") { try dialog() == "" }
            }
        } else {
            try tap(cell, until: "the file picker to close") { try dialog() == "" }
        }
    }
}
