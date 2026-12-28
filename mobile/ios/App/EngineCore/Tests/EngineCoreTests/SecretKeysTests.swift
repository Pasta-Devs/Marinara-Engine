import CryptoKit
import XCTest

@testable import EngineCore

/// The keys to the saved API keys: where they lie, how the file of an older version of the app is taken over, and that
/// no start loses one. The keychain is a stand-in that can refuse, as a locked one does.
final class SecretKeysTests: XCTestCase {
    private final class Store: SecretStore {
        var secret: Data?
        var refusesRead = false
        var refusesSave = false
        private(set) var saves = 0

        func read() throws -> Data? {
            if refusesRead { throw KeychainItem.Refused(status: errSecInteractionNotAllowed) }
            return secret
        }

        func save(_ secret: Data) throws {
            if refusesSave { throw KeychainItem.Refused(status: errSecInteractionNotAllowed) }
            (self.secret, saves) = (secret, saves + 1)
        }
    }

    /// What Node's crypto made of a text and of a purpose with the key `old`, as every other Engine does.
    private static let old = String(repeating: "ab", count: 32)
    private static let sealed = "000102030405060708090a0b:53302b332f730075315f794ac5f4ed0dc68c112e:99bca6a776da7e038c72935ce48f74f7"
    private static let text = "sk-made-up ünïcode"
    private static let derived = "1e3a56942f422a9298272dc062f941b7c61bb70b9ca86f6c6b50dc707e78e00b"

    private let store = Store()
    private var file: URL!

    override func setUpWithError() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("secret-keys-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        addTeardownBlock { try? FileManager.default.removeItem(at: folder) }
        file = folder.appendingPathComponent(".encryption-key")
    }

    /// The app's next start, with what the last one left.
    private func start() throws -> SecretKeys {
        let keys = SecretKeys(store: store, file: file)
        try keys.load(starting: true)
        return keys
    }
    private func leaveFile(_ text: String) throws { try Data(text.utf8).write(to: file) }
    private var fileIsThere: Bool { FileManager.default.fileExists(atPath: file.path) }
    private func open(_ sealed: String, _ keys: SecretKeys) -> String? {
        keys.open(sealed).map { String(decoding: $0, as: UTF8.self) }
    }

    func testANewPhoneMakesOneKeyAndKeepsIt() throws {
        let first = try start()
        let saved = try first.seal(Data(Self.text.utf8))
        XCTAssertNotNil(saved.wholeMatch(of: #/[0-9a-f]{24}:[0-9a-f]+:[0-9a-f]{32}/#), saved)
        XCTAssertNotEqual(try first.seal(Data(Self.text.utf8)), saved, "every secret has its own nonce")
        XCTAssertEqual(open(saved, try start()), Self.text)
        XCTAssertEqual(store.saves, 1)
        XCTAssertFalse(fileIsThere)
    }

    func testTheOldFileGoesOnlyAfterALaterStartFoundItsKeyInTheKeychain() throws {
        try leaveFile(Self.old + "\n")
        let first = try start()
        XCTAssertEqual(open(Self.sealed, first), Self.text, "a key saved by an older version opens at once")
        XCTAssertEqual(first.derive(Data("remote login sessions".utf8)), Self.derived)
        XCTAssertTrue(fileIsThere, "the start that saves the key leaves the file")
        let second = try start()
        XCTAssertFalse(fileIsThere)
        for keys in [second, try start()] { XCTAssertEqual(open(Self.sealed, keys), Self.text) }
        XCTAssertEqual(store.saves, 1, "it is taken over once")
        XCTAssertEqual(store.secret, Data(hex: Self.old))
    }

    func testAStopBeforeTheKeyIsSavedChangesNothing() throws {
        try leaveFile(Self.old)
        store.refusesSave = true
        XCTAssertThrowsError(try start())
        XCTAssertTrue(fileIsThere)
        XCTAssertNil(store.secret)
        store.refusesSave = false
        XCTAssertEqual(open(Self.sealed, try start()), Self.text)
    }

    func testTheFileStaysWhileTheCoreRuns() throws {
        try leaveFile(Self.old)
        let keys = try start()
        try keys.load(starting: false)
        XCTAssertTrue(fileIsThere)
        XCTAssertEqual(open(Self.sealed, keys), Self.text)
    }

    func testDataWithAKeyOfItsOwnAndTheIPhonesKeyBothOpen() throws {
        let own = try start().seal(Data("own".utf8))
        try leaveFile(Self.old)
        for start in 1...3 {
            let keys = try self.start()
            XCTAssertEqual(open(own, keys), "own", "start \(start)")
            XCTAssertEqual(open(Self.sealed, keys), Self.text, "start \(start)")
        }
        XCTAssertFalse(fileIsThere)
        XCTAssertEqual(store.secret?.count, 64)
    }

    func testAKeychainThatDoesNotAnswerIsNotAnEmptyOne() throws {
        let saved = try start().seal(Data(Self.text.utf8))
        try leaveFile(Self.old)
        store.refusesRead = true
        let keys = SecretKeys(store: store, file: file)
        XCTAssertThrowsError(try keys.load(starting: true))
        XCTAssertTrue(keys.all.isEmpty, "no secret is encrypted with a key that is not kept")
        XCTAssertEqual(store.saves, 1)
        XCTAssertTrue(fileIsThere)
        store.refusesRead = false
        try keys.load(starting: false)
        XCTAssertEqual(open(saved, keys), Self.text)
    }

    func testANewKeyThatTheKeychainDoesNotKeepIsNotUsed() throws {
        store.refusesSave = true
        let keys = SecretKeys(store: store, file: file)
        XCTAssertThrowsError(try keys.load(starting: true))
        XCTAssertTrue(keys.all.isEmpty)
    }

    func testWhatHoldsNoKeyIsLeftAsItIs() throws {
        try leaveFile("not a key")
        let keys = try start()
        XCTAssertTrue(keys.fileHasNoKey)
        XCTAssertNil(keys.open(Self.sealed))
        XCTAssertTrue(fileIsThere)
        store.secret = Data(repeating: 1, count: 31)
        XCTAssertThrowsError(try start())
        XCTAssertEqual(store.secret?.count, 31)
    }

    func testOnlyWhatAKeySealedOpens() throws {
        let keys = try start()
        XCTAssertNil(keys.open(Self.sealed), "another iPhone's secret")
        try leaveFile(Self.old)
        let both = try start()
        let parts = Self.sealed.split(separator: ":").map(String.init)
        let flip = { (part: String) in (part.first == "0" ? "1" : "0") + part.dropFirst() }
        for changed in [
            [flip(parts[0]), parts[1], parts[2]], [parts[0], flip(parts[1]), parts[2]], [parts[0], parts[1], flip(parts[2])],
            [parts[0], parts[1], String(parts[2].prefix(30))], [parts[0], parts[1]], ["", "", ""], ["sk-plain"],
        ] { XCTAssertNil(both.open(changed.joined(separator: ":")), "\(changed)") }
    }
}
