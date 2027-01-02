import Foundation
import Security

/// Where a secret of the app lies, apart from the Engine's files.
protocol SecretStore {
    /// The secret, or nil when there is none. Throws when the store does not answer, which says nothing about either.
    func read() throws -> Data?
    /// Puts `secret` in the place of the one that is there.
    func save(_ secret: Data) throws
}

/// One of the app's items in the keychain.
struct KeychainItem: SecretStore {
    let service: String
    let account: String
    /// When the item can be read, and whether it may move to another device: one of the kSecAttrAccessible values.
    let accessible: CFString

    struct Refused: Error, CustomStringConvertible {
        let status: OSStatus
        var description: String { "\(status)" }
    }

    private var item: [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: account]
    }

    func read() throws -> Data? {
        var found: CFTypeRef?
        let status = SecItemCopyMatching(item.merging([kSecReturnData: true]) { $1 } as CFDictionary, &found)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let secret = found as? Data else { throw Refused(status: status) }
        return secret
    }

    func save(_ secret: Data) throws {
        let values: [CFString: Any] = [kSecValueData: secret, kSecAttrAccessible: accessible]
        var status = SecItemUpdate(item as CFDictionary, values as CFDictionary)
        if status == errSecItemNotFound { status = SecItemAdd(item.merging(values) { $1 } as CFDictionary, nil) }
        guard status == errSecSuccess else { throw Refused(status: status) }
    }
}

extension Data {
    var hex: String { map { String(format: "%02x", $0) }.joined() }

    /// The bytes that `hex` writes, two digits each, or nil when it writes none or something else.
    init?(hex: some StringProtocol) {
        let digits = hex.utf8.compactMap { Character(UnicodeScalar($0)).hexDigitValue }
        guard !digits.isEmpty, digits.count == hex.utf8.count, digits.count.isMultiple(of: 2) else { return nil }
        self.init(stride(from: 0, to: digits.count, by: 2).map { UInt8(digits[$0] << 4 | digits[$0 + 1]) })
    }
}
