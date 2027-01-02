import Foundation

/// The cookies the core sets for the interface on this phone. WebKit keeps none for marinara-ui (#11342), so the app
/// does: which cookie goes with which path, and until when, is Foundation's to decide, as for any HTTP client. The page
/// cannot read them (document.cookie is empty there), so each is as good as HttpOnly, and the interface's own requests
/// alone carry them (InterfaceScheme), which is what SameSite=Strict asks for. A cookie with a lifetime outlives the app,
/// in one file of its own storage; one without goes when the app ends, as in Safari.
///
/// The Engine sets two, both only once the person asks: marinara_session, when they sign in on its login page, and
/// marinara_admin_access, when they let this browser keep the admin secret.
///
/// Main thread only.
final class CookieJar {
    private static let address = URL(string: "http://localhost")!
    /// In memory, and of this object's own: an ephemeral session's storage is shared with nothing.
    private let storage = URLSessionConfiguration.ephemeral.httpCookieStorage!
    private let file: URL

    init(file: URL) {
        self.file = file
        guard let data = try? Data(contentsOf: file),
              let kept = try? PropertyListSerialization.propertyList(from: data, format: nil) as? [[String: Any]]
        else { return }
        for properties in kept {
            let named = Dictionary(uniqueKeysWithValues: properties.map { (HTTPCookiePropertyKey($0), $1) })
            if let cookie = HTTPCookie(properties: named) { storage.setCookie(cookie) }
        }
    }

    /// The Cookie header of a request for `path`, or nil when there is none to send.
    func header(for path: String) -> String? {
        guard let url = URL(string: path, relativeTo: Self.address), let cookies = storage.cookies(for: url) else { return nil }
        return HTTPCookie.requestHeaderFields(with: cookies)["Cookie"]
    }

    /// Takes an answer's Set-Cookie headers, one string each.
    func take(_ headers: [String], from path: String) {
        guard !headers.isEmpty, let url = URL(string: path, relativeTo: Self.address)?.absoluteURL else { return }
        for header in headers {
            // One already over (Max-Age=0) takes the place of the cookie it deletes, and is then not sent or kept.
            HTTPCookie.cookies(withResponseHeaderFields: ["Set-Cookie": header], for: url).forEach(storage.setCookie)
        }
        let kept = (storage.cookies ?? []).filter { !$0.isSessionOnly && ($0.expiresDate ?? .distantPast) > Date() }
            .compactMap { cookie in
                cookie.properties.map { properties in Dictionary(uniqueKeysWithValues: properties.map { ($0.rawValue, $1) }) }
            }
        do {
            try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            try PropertyListSerialization.data(fromPropertyList: kept, format: .binary, options: 0).write(to: file, options: .atomic)
        } catch {
            // The file may still hold a cookie the core has just taken back, which the next launch would send again.
            try? FileManager.default.removeItem(at: file)
        }
    }
}
