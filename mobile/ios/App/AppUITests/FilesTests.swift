import Foundation
import XCTest

/// Files and the voice of a person who uses the Engine on this phone (#11270), in the client's own pages and the system's
/// own dialogs: what goes out through the save dialog comes back in through the file picker, a picture comes from Photos
/// and goes to the share sheet, and dictation writes a message. mobile/scripts/ios-interface.mjs compares what a save
/// holds byte for byte, and what it takes in memory. The test starts with an app that was never opened, or one that has
/// this phone's Engine open and no character, whatever else it holds.
final class FilesTests: QCTestCase {
    /// Of this run, since a file of the same name in Files makes the save dialog ask.
    private let ada = "Ada \(Int.random(in: 1000...9999))"

    func testFilesInAndOut() throws {
        try openThisPhone()
        let adaId = try make("/api/characters", ["data": ["name": ada, "description": "Counts things."]])
        let bookId = try make("/api/lorebooks", ["name": "\(ada) book"])
        let chatId = try make("/api/chats", ["name": "\(ada) chat", "mode": "roleplay", "characterIds": [adaId]])
        try make("/api/chats/\(chatId)/messages", ["role": "user", "content": "One, two"])

        try step("a character card goes out as a picture and comes back in") {
            try click("More", "Characters")
            try export("Characters", as: "Compatible PNG Card")
            try save("\(ada).png", shotName: "files-1-save-card")
            try api("DELETE", "/api/characters/\(adaId)")
            try click("Import / Export Characters", "Import\n")
            try pick("\(ada), png", with: "click to browse", several: true, shotName: "files-2-pick-card")
            try waitForOne("/api/characters")
            try click("Close")
        }

        try step("a lorebook goes out as JSON and comes back in") {
            try click("More", "Lorebooks")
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
            dump("before-chat")
            try click("Chats", "Import / Export Chats", "Import\n")
            try pick("\(ada).jsonl, jsonl", with: "click to browse", several: true)
            try waitForOne("/api/chats")
            try click("Close")
        }
        dump("after")
        print("[mobile-qc] temporary \(try state()["temporary"] ?? "")")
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
        try click("More", "Characters")
        try waitFor("the character's card") {
            try js("const card = [...document.querySelectorAll('[data-drag-kind=\"character\"]')].find((one) => one.textContent.includes(\(quote(ada)))); card?.click(); return Boolean(card)") as? Bool == true
        }
        pause(3)
        dump("editor")
        let avatar = app.webViews.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'upload avatar'")).firstMatch
        try tapInPage(avatar, "Upload avatar")
        pause(3)
        dump("avatar-menu")
        app.buttons["Take Photo"].firstMatch.tap()
        pause(5)
        dump("camera")
        for label in ["Cancel", "OK", "Close"] where app.buttons[label].firstMatch.exists { app.buttons[label].firstMatch.tap(); break }
        pause(3)
        try tapInPage(avatar, "Upload avatar")
        pause(3)
        app.buttons["Photo Library"].firstMatch.tap()
        pause(8)
        dump("photos")
        app.images.matching(NSPredicate(format: "label BEGINSWITH 'Photo'")).firstMatch.tap()
        pause(5)
        dump("photos-picked")
        for label in ["Add", "Done", "Choose"] where app.buttons[label].firstMatch.exists { app.buttons[label].firstMatch.tap(); break }
        pause(5)
        dump("avatar-set")
        print("[mobile-qc] temporary \(try state()["temporary"] ?? "")")
        print("[mobile-qc] ada \(try names("/api/characters"))")
    }

    // MARK: The client

    private func openThisPhone() throws {
        app.launch()
        try waitFor("the choice or this phone's Engine", timeout: 120) {
            try state()["front"] as? String == "engine" || phoneButton.exists
        }
        if phoneButton.exists {
            phoneButton.tap()
            try waitForPhoneHome()
            skipTutorial()
        } else {
            try waitForPhoneHome()
        }
    }

    /// Clicks the client's controls one after another, each by how its name begins (interface-cases.mjs, clickThrough).
    private func click(_ names: String...) throws {
        if names.first == "More" { _ = try clickOne("Close panel") }
        for name in names {
            try waitFor("the client's button \(name)", timeout: 30) { try clickOne(name) }
        }
    }

    private func clickOne(_ name: String) throws -> Bool {
        try js("""
            const found = [...document.querySelectorAll("button, [role=button], [role=menuitem], [role=tab], a")].find((one) =>
              one.offsetParent && (one.getAttribute("aria-label") || one.innerText.trimStart()).startsWith(\(quote(name))));
            found?.click();
            return Boolean(found);
            """) as? Bool == true
    }

    /// Exports everything a panel of the client lists, which is one thing here.
    private func export(_ what: String, as format: String) throws {
        try click("Import / Export \(what)", "Export\n")
        try waitFor("the list of \(what) to choose from") {
            try js("const all = document.querySelector('[role=dialog] input[type=checkbox]'); all?.click(); return Boolean(all)") as? Bool == true
        }
        try click("Export (1)", format)
    }

    /// Clicks a link with a download name, as the client's own are.
    private func saveLink(_ address: String, as name: String) throws {
        try js("""
            const link = Object.assign(document.createElement("a"), { href: \(quote(address)), download: \(quote(name)) });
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

    /// Waits until something of this run's name is in a list of the Engine's.
    private func waitForOne(_ path: String) throws {
        try waitFor("what was picked in \(path)", timeout: 60) { try names(path).contains { $0.contains(ada) } }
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

    /// Every row of a list of the Engine's, as text.
    private func names(_ path: String) throws -> [String] {
        (try js("return (await (await fetch(\(quote(path)))).json()).map((one) => JSON.stringify(one))") as? [String]) ?? []
    }

    // MARK: The system's dialogs

    private func dialog() throws -> String { try state()["presented"] as? String ?? "" }

    /// Waits for the save dialog with a file whose name begins with this, saves it on this phone and checks that the app
    /// keeps no copy. Answers the name Files shows.
    @discardableResult
    private func save(_ beginning: String, shotName: String? = nil) throws -> String {
        var name = ""
        try waitFor("the save dialog for \(beginning)", timeout: 180) {
            let now = try state()
            name = (now["reached"] as? [[String: Any]])?.last?["name"] as? String ?? ""
            return name.hasPrefix(beginning) && now["presented"] as? String == "UIDocumentPickerViewController"
        }
        print("[mobile-qc] the save dialog offers \(name)")
        let button = app.buttons["DOCPicker.actionButton"]
        XCTAssertTrue(button.waitForExistence(timeout: 60), "the save dialog's Save")
        pause(2)
        if let shotName { shot(shotName) }
        button.tap()
        try waitFor("\(name) saved", timeout: 60) { try logged("Saved \(name)") > 0 }
        try waitFor("the dialog to close", timeout: 15) { try dialog() == "" }
        // The dialog's own view goes a moment after it says it closed; a tap before then is lost.
        pause(2)
        return name
    }

    /// Opens a file input of the client by a tap on its button, and picks a file by the beginning of its name in Files.
    private func pick(_ file: String, with button: String, several: Bool = false, shotName: String? = nil) throws {
        let opener = app.webViews.buttons.matching(NSPredicate(format: "label CONTAINS %@", button)).firstMatch
        XCTAssertTrue(opener.waitForExistence(timeout: 15), "the client's button \(button)")
        let moved = try js("""
            const one = [...document.querySelectorAll("button")].findLast((one) => one.offsetParent &&
              (one.getAttribute("aria-label") ?? one.innerText).includes(\(quote(button))));
            const before = one?.getBoundingClientRect().top;
            one?.scrollIntoView({ block: "center" });
            await new Promise((resolve) => setTimeout(resolve, 1000));
            return [one?.outerHTML.slice(0, 200), before, one?.getBoundingClientRect().top].join();
            """)
        print("[mobile-qc] moved \(moved ?? "")")
        try tapInPage(opener, button)
        // iOS asks where a picture comes from first.
        let files = app.buttons["Choose File"].firstMatch
        let cell = app.cells.matching(NSPredicate(format: "identifier BEGINSWITH %@", file)).firstMatch
        try waitFor("the file picker", timeout: 30) {
            if files.exists { files.tap() }
            return cell.exists
        }
        pause(1)
        if let shotName { shot(shotName) }
        XCTAssertTrue(cell.isEnabled, "\(file) can be picked")
        cell.tap()
        if several { app.buttons["Open"].firstMatch.tap() }
    }

    private func dump(_ what: String) {
        print("[mobile-qc] SCREEN \(what):\n\(app.debugDescription)")
        shot(what)
    }
}
