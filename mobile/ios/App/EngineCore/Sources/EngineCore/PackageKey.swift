import Foundation
import Security

/// The secret this iPhone marks a package with when it downloads it from the official catalog (#11634). The core runs a
/// package's code only with a mark that this secret made, so the secret must not travel with the data folder: the
/// keychain keeps an item with this accessibility on the device that made it. A backup restored to another iPhone brings
/// the packages, their marks and no secret, and the core has that iPhone download them again.
enum PackageKey {
    private static let item = KeychainItem(
        service: "marinara.official-packages", account: "download-mark",
        accessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly)

    /// The secret as hexadecimal text, made the first time. Empty when the keychain does not answer: the core then runs no
    /// package's code until it does. A secret that is there is never replaced, since its packages would stop with it.
    static func read(note: (String) -> Void) -> String {
        #if os(iOS)
        do {
            if let secret = try item.read() {
                if secret.count == 32 { return secret.hex }
                note("The keychain's secret for the packages has \(secret.count) bytes and not 32")
                return ""
            }
        } catch {
            note("The keychain did not give the packages' secret: \(error)")
            return ""
        }
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { return "" }
        do {
            try item.save(Data(bytes))
        } catch {
            note("The keychain did not keep the packages' secret: \(error)")
            return ""
        }
        return Data(bytes).hex
        #else
        // The Mac program that checks the scheme and the plugins (Mac/main.swift) runs no packages, and it leaves the
        // keychain of the person's Mac alone.
        return ""
        #endif
    }
}
