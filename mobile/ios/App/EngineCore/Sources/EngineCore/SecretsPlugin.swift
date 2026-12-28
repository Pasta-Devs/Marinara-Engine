import CryptoKit
import Foundation
import Security

/// The encryption of the saved API keys and other secrets for the core (#11270), with iOS's CryptoKit: AES-256-GCM, as
/// every other Engine does it, so what one of them saved opens here with its key. mobile/core/ios-secrets.mjs is the
/// core's half. The keys never leave the app.
///
/// A call is a POST to marinara-core://app/secrets/<call> with a text as its body, and `length`, its bytes, since WebKit
/// hands a scheme handler no bytes for some kinds of body. "seal" answers the text encrypted, as
/// "<nonce>:<text>:<tag>" in hexadecimal, "open" what it encrypted, and "derive" the HMAC-SHA-256 of a purpose, in
/// hexadecimal. 422 says that no key opens the text, and 503 that the keychain does not answer: the core then takes a
/// secret for neither read nor lost.
///
/// The core's worker calls it itself and waits for the answer, with a key of its own that opens nothing else (CoreScheme).
public final class SecretsPlugin: CorePlugin {
    #if os(iOS)
    /// The app's. The keychain gives the keys from the first unlock after a restart on, so a reply that ends while the
    /// iPhone is locked has them. They move to a new iPhone with an encrypted backup and with iOS's direct transfer.
    public static let app = SecretsPlugin(
        store: KeychainItem(
            service: "marinara.saved-secrets", account: "keys", accessible: kSecAttrAccessibleAfterFirstUnlock),
        folder: DeviceFilesPlugin.appFolder)
    #endif

    public let name = "secrets"
    public let answersWorker = true
    private let queue = DispatchQueue(label: "net.marinaraengine.app.secrets", qos: .userInitiated)
    private let keys: SecretKeys

    /// `folder` is the Engine's, whose data folder holds the key of a version of the app before this.
    init(store: SecretStore, folder: URL) {
        keys = SecretKeys(store: store, file: folder.appendingPathComponent("data/.encryption-key"))
    }

    /// Before the core lists its files: an old key file may go now.
    public func pageLoads(note: (String) -> Void) {
        queue.sync {
            do {
                try keys.load(starting: true)
                if keys.fileHasNoKey { note("The Engine's old key file holds no key, and stays") }
            } catch {
                note("The keychain did not give the key to the saved API keys: \(error)")
            }
        }
    }

    public func answer(_ request: CoreRequest, _ reply: CoreReply) {
        queue.async { [self] in
            guard request.whole("length") == Int64(request.body.count) else { return reply.send(400) }
            do {
                if keys.all.isEmpty { try keys.load(starting: false) }
                switch request.call {
                case "seal": reply.send(200, [:], Data(try keys.seal(request.body).utf8))
                case "open":
                    guard let text = keys.open(String(decoding: request.body, as: UTF8.self)) else { return reply.send(422) }
                    reply.send(200, [:], text)
                case "derive": reply.send(200, [:], Data(keys.derive(request.body).utf8))
                default: reply.send(400)
                }
            } catch {
                reply.send(503)
            }
        }
    }
}

/// The keys that open the saved secrets. The first one encrypts. There are more when the data folder came with a key of
/// its own, from an older version of the app: secrets of both keys may lie in it, so none is ever given up.
///
/// An older version kept its key in a file in the data folder. Its takeover needs two starts: the first saves the key in
/// the keychain, and the file goes only when a later one finds it there. The app may stop at any point between.
final class SecretKeys {
    private(set) var all: [SymmetricKey] = []
    /// Whether the old file is there and holds something else.
    private(set) var fileHasNoKey = false
    private let store: SecretStore
    private let file: URL
    private static let length = 32

    struct Damaged: Error {}

    init(store: SecretStore, file: URL) {
        (self.store, self.file) = (store, file)
    }

    /// Reads the keys, takes over the file's and makes the first one. Throws, with no key read, when the keychain does not
    /// answer, holds something else or did not keep a key: a secret encrypted with that one could never be read again.
    /// `starting`: the core does not run yet, so the file may go.
    func load(starting: Bool) throws {
        all = []
        let saved = try store.read() ?? Data()
        guard saved.count.isMultiple(of: Self.length) else { throw Damaged() }
        var keys = stride(from: 0, to: saved.count, by: Self.length).map {
            SymmetricKey(data: saved.dropFirst($0).prefix(Self.length))
        }
        let old = try keyInFile()
        if let old, keys.contains(old) {
            if starting { try? FileManager.default.removeItem(at: file) }
        } else if let new = old ?? (keys.isEmpty ? SymmetricKey(size: .bits256) : nil) {
            keys.append(new)
            try store.save(Data(keys.flatMap { $0.withUnsafeBytes(Array.init) }))
        }
        all = keys
    }

    private func keyInFile() throws -> SymmetricKey? {
        fileHasNoKey = false
        guard FileManager.default.fileExists(atPath: file.path) else { return nil }
        let text = String(decoding: try Data(contentsOf: file), as: UTF8.self)
        guard let key = Data(hex: text.trimmingCharacters(in: .whitespacesAndNewlines)), key.count == Self.length else {
            fileHasNoKey = true
            return nil
        }
        return SymmetricKey(data: key)
    }

    func seal(_ text: Data) throws -> String {
        let box = try AES.GCM.seal(text, using: all[0])
        return [Data(box.nonce), box.ciphertext, box.tag].map(\.hex).joined(separator: ":")
    }

    /// Nil when it is not what seal() writes, was changed, or no key opens it.
    func open(_ sealed: String) -> Data? {
        let parts = sealed.split(separator: ":").compactMap { Data(hex: $0) }
        guard parts.count == 3, let nonce = try? AES.GCM.Nonce(data: parts[0]),
              let box = try? AES.GCM.SealedBox(nonce: nonce, ciphertext: parts[1], tag: parts[2])
        else { return nil }
        return all.lazy.compactMap { try? AES.GCM.open(box, using: $0) }.first
    }

    func derive(_ purpose: Data) -> String {
        Data(HMAC<SHA256>.authenticationCode(for: purpose, using: all[0])).hex
    }
}
