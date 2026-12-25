import Foundation
import Security

/// The secret this iPhone marks a package with when it downloads it from the official catalog (#11634). The core runs a
/// package's code only with a mark that this secret made, so the secret must not travel with the data folder: the
/// keychain keeps an item with this accessibility on the device that made it. A backup restored to another iPhone brings
/// the packages, their marks and no secret, and the core has that iPhone download them again.
enum PackageKey {
    private static var item: [CFString: Any] {
        [
            kSecClass: kSecClassGenericPassword,
            kSecAttrService: "marinara.official-packages",
            kSecAttrAccount: "download-mark",
        ]
    }

    /// The secret as hexadecimal text, made the first time. Empty when the keychain does not answer: the core then runs no
    /// package's code until it does. A secret that is there is never replaced, since its packages would stop with it.
    static func read(note: (String) -> Void) -> String {
        #if os(iOS)
        var found: CFTypeRef?
        let query = item.merging([kSecReturnData: true]) { $1 }
        let status = SecItemCopyMatching(query as CFDictionary, &found)
        if status == errSecSuccess, let secret = found as? Data, secret.count == 32 { return hex(secret) }
        guard status == errSecItemNotFound else {
            note("The keychain did not give the packages' secret: \(status)")
            return ""
        }
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { return "" }
        let made = item.merging([
            kSecValueData: Data(bytes),
            kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]) { $1 }
        let added = SecItemAdd(made as CFDictionary, nil)
        guard added == errSecSuccess else {
            note("The keychain did not keep the packages' secret: \(added)")
            return ""
        }
        return hex(Data(bytes))
        #else
        // The Mac program that checks the scheme and the plugins (Mac/main.swift) runs no packages, and it leaves the
        // keychain of the person's Mac alone.
        return ""
        #endif
    }

    private static func hex(_ bytes: Data) -> String {
        bytes.map { String(format: "%02x", $0) }.joined()
    }
}
