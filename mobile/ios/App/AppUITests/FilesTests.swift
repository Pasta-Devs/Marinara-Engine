import Foundation
import XCTest

/// Files and the voice of a person who uses the Engine on this phone (#11270), in the client's own pages and the system's
/// own dialogs: what goes out through the save dialog comes back in through the file picker, a picture comes from Photos
/// and goes to the share sheet, and dictation writes a message. mobile/scripts/ios-interface.mjs compares what a save
/// holds byte for byte. Each test starts with an app that was never opened, or that has this phone's Engine open.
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
            try export("Characters", as: "Compatible PNG Card")
            try save("\(ada).png", shotName: "files-1-save-card")
            try api("DELETE", "/api/characters/\(adaId)")
            try click("Import / Export Characters", "Import\n")
            try pick("\(ada), png", with: "click to browse", several: true, shotName: "files-2-pick-card")
            try waitForOne("/api/characters")
            try click("Close")
        }

        try step("a lorebook goes out as JSON and comes back in") {
            try openPanel("Lorebooks")
            try export("Lorebooks", as: "Marinara Native")
            let name = try save(ada)
            try api("DELETE", "/api/lorebooks/\(bookId)")
            try click("Import / Export Lorebooks", "Import\n")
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
            try click("Import / Export Chats", "Import\n")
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
            try click("Data", "Backup & Restore", "Export Profile")
            try click("Marinara Native")
            try click("Export ZIP")
            let started = Date()
            let name = try save("marinara-profile")
            print("[mobile-qc] the profile went out as \(name) in \(Date().timeIntervalSince(started)) s")
        }
        try step("and comes back in") {
            try pick("marinara-profile", with: "Import Profile")
            let started = Date()
            // The dialog's, not the panel's "Import Profile".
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
            photo.tap()
            // Not "Add": the page under the picker has a button of that name.
            let done = app.buttons["Done"].firstMatch
            XCTAssertTrue(done.waitForExistence(timeout: 30), "the picker's Done")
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

    /// Clicks the client's controls one after another, each by how its name begins (interface-cases.mjs, clickThrough).
    private func click(_ names: String...) throws {
        for name in names {
            try waitFor("the client's button \(name)", timeout: 30) { try clickOne(name) }
        }
    }

    /// Loads the interface again, which then shows what the test made behind its back.
    private func reload() throws {
        try js("window.qcOld = true; setTimeout(() => location.reload()); return true")
        try waitFor("the page to go") { try js("return !window.qcOld") as? Bool == true }
        try waitForInterface()
    }

    /// The client covers a chat with a note and then with its help, each once, until a tap closes it: on a phone a tap on
    /// the help's own button, and on an iPad one anywhere.
    private func uncover() throws {
        _ = try clickOne("Got it") || clickOne("Tap a section you want")
        try js("document.querySelector('[data-chat-help-overlay]')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return true")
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

    private func waitForInterface() throws {
        try waitFor("the interface", timeout: 90) {
            try uncover()
            return try js("return Boolean(document.querySelector('[aria-label=\"Home\"]'))") as? Bool == true
        }
        pause(2)
    }

    /// Opens one of the client's panels, which a launch may open again by itself: its button in the menu then closes it.
    private func openPanel(_ name: String) throws {
        let place = name == "Chats" ? "[aria-label='Close chats']" : "[data-component=RightPanel][aria-label='\(name)']"
        let there = "return Boolean([...document.querySelectorAll(\(quote(place)))].some((one) => one.checkVisibility()))"
        try waitFor("the client's panel \(name)", timeout: 60) {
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

    private func clickOne(_ name: String) throws -> Bool {
        try js("""
            const found = [...document.querySelectorAll("button, [role=button], [role=menuitem], [role=tab], a")].find((one) =>
              one.checkVisibility() && (one.getAttribute("aria-label") || one.innerText.trimStart() || one.title).startsWith(\(quote(name))));
            found?.click();
            return Boolean(found);
            """) as? Bool == true
    }

    /// Exports this run's own from what a panel of the client lists.
    private func export(_ what: String, as format: String) throws {
        try click("Import / Export \(what)", "Export\n")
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

    @discardableResult
    private func make(_ path: String, _ body: [String: Any]) throws -> String {
        try XCTUnwrap((api("POST", path, body) as? [String: Any])?["id"] as? String)
    }

    /// A chat, and one more beside it: over a person's only chat the client opens its help.
    private func makeChat(with characterId: String) throws -> String {
        try make("/api/chats", ["name": "Another chat", "mode": "roleplay", "characterIds": [characterId]])
        return try make("/api/chats", ["name": "\(ada) chat", "mode": "roleplay", "characterIds": [characterId]])
    }

    /// Waits until something of this run's name is in a list of the Engine's.
    private func waitForOne(_ path: String) throws {
        try waitFor("what was picked in \(path)", timeout: 60) {
            (try js("return await (await fetch(\(quote(path)))).text()") as? String)?.contains(ada) == true
        }
    }

    /// A request of the page's own to the Engine.
    @discardableResult
    private func api(_ method: String, _ path: String, _ body: [String: Any]? = nil) throws -> Any? {
        let sent = try body.map { String(decoding: try JSONSerialization.data(withJSONObject: $0), as: UTF8.self) }
        return try js("""
            const answer = await fetch(\(quote(path)), { method: \(quote(method)), body: \(sent.map(quote) ?? "undefined"),
              headers: { "x-marinara-csrf": "1"\(sent == nil ? "" : ", \"content-type\": \"application/json\"") } });
            const text = await answer.text();
            if (!answer.ok) throw new Error(answer.status + " " + text);
            return text ? JSON.parse(text) : null;
            """)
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
        XCTAssertTrue(app.buttons["DOCPicker.actionButton"].waitForExistence(timeout: 60), "the save dialog's Save")
        pause(2)
        return file["name"] as? String ?? ""
    }

    /// Taps something of a dialog of the system's until this is so. The system can drop a tap while another process still
    /// draws the dialog.
    private func tap(_ target: XCUIElement, until what: String, _ done: () throws -> Bool) throws {
        var tapped = Date.distantPast
        try waitFor(what, timeout: 90) {
            if try done() { return true }
            if Date().timeIntervalSince(tapped) > 10, target.exists {
                target.tap()
                tapped = Date()
            }
            return try done()
        }
    }

    /// Saves the file that the save dialog offers on this phone, and checks that the app keeps no copy.
    @discardableResult
    private func save(_ beginning: String, shotName: String? = nil) throws -> String {
        let name = try waitForSave(beginning)
        if let shotName { shot(shotName) }
        let replace = app.alerts.buttons["Replace"].firstMatch
        try tap(app.buttons["DOCPicker.actionButton"], until: "\(name) saved") {
            // A profile's name is always the same, and an earlier run may have saved one here.
            if replace.exists { replace.tap() }
            return try logged("Saved \(name)") > 0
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
        try waitFor("the file picker", timeout: 30) {
            if files.exists { files.tap() }
            return cell.exists
        }
        pause(1)
        if let shotName { shot(shotName) }
        XCTAssertTrue(cell.isEnabled, "\(file) can be picked")
        if several {
            let open = app.buttons["Open"].firstMatch
            try tap(cell, until: "\(file) selected") { cell.isSelected }
            try tap(open, until: "the file picker to close") { try dialog() == "" }
        } else {
            try tap(cell, until: "the file picker to close") { try dialog() == "" }
        }
    }
}
