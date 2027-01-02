import Capacitor
import DeclaredAgeRange
import EngineCore
import Foundation
import Network
import WebKit

/// The connect screen's native half (mobile/connect/connect.mjs calls it): what the screen shows when it opens, the check
/// of an address before the app saves and opens it, and the start of the Engine on this phone. The rules are the Android
/// app's (HostPlugin.java).
@objc(HostPlugin)
final class HostPlugin: CAPInstancePlugin, CAPBridgedPlugin {
    let identifier = "HostPlugin"
    let jsName = "Host"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "state", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ageRangeDue", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ageRange", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "confirmAdult", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "acceptTerms", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startOnPhone", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
    ]

    private weak var main: MainViewController?

    init(main: MainViewController) {
        self.main = main
        super.init()
    }

    /// The saved address, whether to open it at once, and why the screen shows; and, in "phone", the same for the Engine on
    /// this phone. An app that was built without the Engine leaves "phone" out, and the screen is the connect box alone.
    /// connect.mjs lists the fields. The screen opens what was chosen last once.
    @objc func state(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let main = self?.main else { return call.reject("The app has no screen") }
            let saved = main.saved ?? ""
            let opens = main.engine != nil
                || main.passedFirstScreen && main.opensLast && (main.choseThisPhone || !saved.isEmpty)
            var state: [String: Any] = [
                "address": saved, "autoConnect": main.opensLast && !main.choseThisPhone && !saved.isEmpty,
                "adult": main.isAdult, "terms": UserDefaults.standard.integer(forKey: "terms"),
            ]
            if let reason = main.reason { state["error"] = reason }
            state["change"] = main.change
            if EngineFiles.app != nil {
                let unsupported = Self.unsupported
                var phone: [String: Any] = ["autoStart": main.opensLast && main.choseThisPhone && unsupported == nil]
                if let unsupported { phone["unsupported"] = unsupported }
                if let failure = main.phoneFailure {
                    phone["error"] = failure.code
                    if let detail = failure.detail { phone["detail"] = detail }
                }
                state["phone"] = phone
            }
            main.opensLast = false
            main.reason = nil
            main.change = false
            main.phoneFailure = nil
            // The page takes the keyboard's focus only when it waits for a person (ConnectViewController).
            if !opens { self?.webView?.becomeFirstResponder() }
            call.resolve(state)
        }
    }

    /// Whether the law where the person lives has apps ask Apple for the age range, which iOS knows from the Apple Account.
    /// Before iOS 26.2 nothing says so, and the connect screen asks by itself.
    @objc func ageRangeDue(_ call: CAPPluginCall) {
        guard #available(iOS 26.2, *) else { return call.resolve() }
        Task {
            let due: Bool?
            if #available(iOS 26.4, *) {
                due = try? await AgeRangeService.shared.requiredRegulatoryFeatures.contains(.declaredAgeRangeRequired)
            } else {
                due = try? await AgeRangeService.shared.isEligibleForAgeFeatures
            }
            call.resolve(["due": due ?? false])
        }
    }

    /// Has iOS ask the person to share the age range, in a sheet of its own, and says whether it is an adult's. It resolves
    /// with nothing when they do not share it, and the connect screen asks by itself. The app keeps nothing of the range.
    @objc func ageRange(_ call: CAPPluginCall) {
        guard #available(iOS 26.2, *) else { return call.resolve() }
        Task { @MainActor [weak self] in
            guard let main = self?.main,
                case let .sharing(range)? = try? await AgeRangeService.shared.requestAgeRange(ageGates: 18, in: main)
            else { return call.resolve() }
            if let lowest = range.lowerBound, lowest >= 18 {
                call.resolve(["adult": true])
            } else if let highest = range.upperBound, highest < 18 {
                call.resolve(["adult": false])
            } else {
                call.resolve()
            }
        }
    }

    /// The person is 18 or older. Kept for as long as the app is installed, whatever happens to the terms after that. The
    /// connect screen shows a last word to a person who is not: an app on an iPhone does not close itself (QA1561).
    @objc func confirmAdult(_ call: CAPPluginCall) {
        UserDefaults.standard.set(Date(), forKey: "adultAt")
        call.resolve()
    }

    /// The person accepted this version of the terms of use. The connect screen opens no Engine before (first-start.mjs).
    @objc func acceptTerms(_ call: CAPPluginCall) {
        UserDefaults.standard.set(call.getInt("version") ?? 0, forKey: "terms")
        UserDefaults.standard.set(Date(), forKey: "termsAcceptedAt")
        call.resolve()
    }

    /// Checks that an address answers, then saves and opens it. Resolves with an error code when it does not.
    @objc func connect(_ call: CAPPluginCall) {
        let origin = Address.origin(ofTyped: call.getString("address") ?? "")
        Task { @MainActor [weak self] in
            guard let main = self?.main else { return call.reject("The app has no screen") }
            guard let origin else {
                main.pick()
                return call.resolve(["error": "invalid"])
            }
            let check = await main.open(origin)
            if let error = check.error {
                var result: [String: Any] = ["error": error]
                if check.status != 0 { result["status"] = check.status }
                return call.resolve(result)
            }
            call.resolve([:])
        }
    }

    /// Opens the app's page in iOS's settings, where the person can allow the camera they refused.
    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let page = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(page) }
            call.resolve()
        }
    }

    /// Starts the Engine on this phone, and shows its interface in place of the connect screen once it is ready. Resolves
    /// then, or with an error code and what the core said when it does not start.
    ///
    /// In a release build nothing else starts the core. Capacitor hands the app the calls of its own page's main frame
    /// alone (WebViewDelegationHandler.swift), and this looks once more where that page is. The pages of an Engine are in
    /// another web view, which has no Capacitor.
    @objc func startOnPhone(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self, let main, let page = webView?.url, let own = bridge?.config.localURL,
                  page.scheme == own.scheme, page.host == own.host
            else { return call.reject("Only the connect screen starts the Engine on this phone") }
            guard #available(iOS 17.4, *), Self.unsupported == nil else {
                return call.resolve(["error": "start_failed", "detail": "The Engine needs iOS \(EngineFiles.systemFloor)"])
            }
            main.startOnPhone { failure in
                guard let failure else { return call.resolve([:]) }
                var result: [String: Any] = ["error": failure.code]
                if let detail = failure.detail { result["detail"] = detail }
                call.resolve(result)
            }
        }
    }

    /// Why this phone cannot run the Engine, for the connect screen to say, or nil when it can: the system, its version
    /// and the version it takes.
    private static var unsupported: [String: Any]? {
        var tooOld = true
        if #available(iOS 17.4, *) { tooOld = false }
        #if DEBUG
        if ProcessInfo.processInfo.environment["MARINARA_DRIVER_OLD_SYSTEM"] != nil { tooOld = true }
        #endif
        guard tooOld else { return nil }
        let device = UIDevice.current
        return ["app": device.systemName, "installed": device.systemVersion, "needed": EngineFiles.systemFloor]
    }
}

/// An Engine's address: the rules of HostPlugin.java.
enum Address {
    struct Check {
        var origin = ""
        var error: String?
        var status = 0
    }

    private static let timeout: TimeInterval = 8
    private static let maxRedirects = 3

    /// A session that keeps nothing: no cookies, no cache, no sign-in.
    private static let session: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest = timeout
        configuration.httpCookieAcceptPolicy = .never
        configuration.httpShouldSetCookies = false
        configuration.urlCredentialStorage = nil
        configuration.urlCache = nil
        configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: configuration)
    }()

    /// Hands each redirect back as the answer, so the check sees where it leads.
    private final class NoRedirects: NSObject, URLSessionTaskDelegate {
        func urlSession(
            _ session: URLSession,
            task: URLSessionTask,
            willPerformHTTPRedirection response: HTTPURLResponse,
            newRequest request: URLRequest,
            completionHandler: @escaping (URLRequest?) -> Void
        ) {
            completionHandler(nil)
        }
    }

    /// Requests <origin>/api/health with 8-second limits. Any answer below 500 counts, a 401 or 403 included. A
    /// redirect to the same host moves the address there, and a redirect within the address counts as an answer. So does
    /// one to another site: a proxy wants a sign-in there first, which the web view shows (EngineViewController). It may
    /// not leave https for that. A redirect that leads nowhere, or on and on, fails.
    static func check(_ origin: String) async -> Check {
        var current = origin
        var redirects = 0
        while true {
            guard let url = URL(string: current + "/api/health") else { return Check(error: "invalid") }
            do {
                // The status and headers are all the check reads, as on Android. The 8 seconds count from the last
                // bytes that came, so a body that never ends would hold the check for good.
                let (body, response) = try await session.bytes(for: URLRequest(url: url), delegate: NoRedirects())
                body.task.cancel()
                let http = response as? HTTPURLResponse
                let status = http?.statusCode ?? 0
                let isRedirect = (300..<400).contains(status)
                let location = isRedirect ? http?.value(forHTTPHeaderField: "Location") : nil
                let moved = movedOrigin(from: current, to: location)
                if let moved, moved != current, redirects < maxRedirects {
                    current = moved
                    redirects += 1
                    continue
                }
                if isRedirect, moved != current {
                    guard moved == nil, let site = otherSite(from: current, to: location) else { return Check(error: "redirect") }
                    if current.hasPrefix("https:"), site.scheme?.lowercased() == "http" { return Check(error: "sign_in_insecure") }
                }
                if status >= 500 { return Check(error: "server", status: status) }
                return Check(origin: current)
            } catch {
                return Check(error: await reason(for: error, at: current))
            }
        }
    }

    /// The error code of connect/strings.mjs for a failed request or page load, or `otherwise`.
    static func reason(for error: Error, at origin: String, otherwise: String = "unreachable") async -> String {
        guard let error = error as? URLError else { return otherwise }
        switch error.code {
        case .cannotFindHost, .dnsLookupFailed:
            return "not_found"
        case .serverCertificateUntrusted, .serverCertificateHasBadDate, .serverCertificateHasUnknownRoot,
             .serverCertificateNotYetValid, .secureConnectionFailed, .clientCertificateRejected,
             .clientCertificateRequired:
            return "certificate"
        case .appTransportSecurityRequiresSecureConnection:
            return "insecure"
        case .timedOut:
            return await localNetworkDenied(origin) ? "local_network" : "timeout"
        default:
            return await localNetworkDenied(origin) ? "local_network" : otherwise
        }
    }

    /// Whether iOS keeps the app off the local network, because the user turned Local Network off for it (or has not
    /// answered its prompt yet). A connection to the address says so within three seconds.
    static func localNetworkDenied(_ origin: String) async -> Bool {
        // URL keeps a port above 65535, which a redirect can give.
        guard let url = URL(string: origin), let host = url.host,
              let port = UInt16(exactly: defaultPort(url)).flatMap(NWEndpoint.Port.init(rawValue:))
        else { return false }
        let probe = Probe(NWConnection(host: NWEndpoint.Host(host), port: port, using: .tcp))
        return await withCheckedContinuation { continuation in probe.start(continuation) }
    }

    /// One connection that answers once, on its own queue.
    private final class Probe {
        let connection: NWConnection
        let queue = DispatchQueue(label: "net.marinaraengine.app.local-network")
        var continuation: CheckedContinuation<Bool, Never>?

        init(_ connection: NWConnection) { self.connection = connection }

        func start(_ continuation: CheckedContinuation<Bool, Never>) {
            self.continuation = continuation
            connection.stateUpdateHandler = { state in
                switch state {
                case .ready, .waiting, .failed: self.answer()
                default: break
                }
            }
            connection.start(queue: queue)
            queue.asyncAfter(deadline: .now() + 3) { self.answer() }
        }

        private func answer() {
            guard let continuation else { return }
            self.continuation = nil
            let denied = connection.currentPath?.unsatisfiedReason == .localNetworkDenied
            connection.cancel()
            continuation.resume(returning: denied)
        }
    }

    /// The origin of an address the connect screen sends (its URL.origin): a bare http or https address, or nil.
    static func origin(ofTyped address: String) -> String? {
        let text = address.trimmingCharacters(in: .whitespaces)
        guard let parts = URLComponents(string: text), let scheme = parts.scheme?.lowercased(),
              scheme == "http" || scheme == "https", let host = parts.host, !host.isEmpty,
              parts.user == nil, parts.password == nil, parts.path.isEmpty || parts.path == "/",
              parts.query == nil, parts.fragment == nil,
              let start = text.range(of: "://")
        else { return nil }
        var authority = text[start.upperBound...]
        if authority.hasSuffix("/") { authority = authority.dropLast() }
        return "\(scheme)://\(authority)"
    }

    /// Where a redirect from <origin>/api/health goes, as an origin, when it stays on the same host; else nil.
    static func movedOrigin(from origin: String, to location: String?) -> String? {
        guard let location, let base = URL(string: origin + "/api/health"),
              let to = URL(string: location, relativeTo: base)?.absoluteURL,
              let scheme = to.scheme?.lowercased(), scheme == "http" || scheme == "https",
              to.user == nil, let host = to.host, let from = URL(string: origin)?.host,
              host.caseInsensitiveCompare(from) == .orderedSame
        else { return nil }
        let shownHost = host.contains(":") ? "[\(host)]" : host
        return "\(scheme)://\(shownHost)\(to.port.map { ":\($0)" } ?? "")"
    }

    /// Where a redirect from <origin>/api/health goes when that is a web address on another host; else nil.
    static func otherSite(from origin: String, to location: String?) -> URL? {
        guard let location, let base = URL(string: origin + "/api/health"),
              let to = URL(string: location, relativeTo: base)?.absoluteURL,
              ["http", "https"].contains(to.scheme?.lowercased() ?? ""),
              to.user == nil, let host = to.host, !host.isEmpty, let from = base.host,
              host.caseInsensitiveCompare(from) != .orderedSame
        else { return nil }
        return to
    }

    /// Whether a URL has an origin's scheme, host and port.
    static func sameOrigin(_ url: URL?, _ origin: String) -> Bool {
        guard let url, let other = URL(string: origin) else { return false }
        return same(url.scheme, url.host, defaultPort(url), as: other)
    }

    /// Whether a frame's or a request's security origin is an origin (scheme, host and port).
    static func sameOrigin(_ security: WKSecurityOrigin, _ origin: String) -> Bool {
        guard let other = URL(string: origin) else { return false }
        return same(security.protocol, security.host, port(security.port, of: security.protocol), as: other)
    }

    /// Whether a sign-in's protection space is an origin's: its protocol, host and port. A proxy's never is.
    static func sameOrigin(_ space: URLProtectionSpace, _ origin: String) -> Bool {
        guard !space.isProxy(), let other = URL(string: origin) else { return false }
        return same(space.protocol, space.host, port(space.port, of: space.protocol), as: other)
    }

    /// An address's origin for the log (scheme, host and port), or its scheme alone, so the log keeps no path.
    static func shownOrigin(_ url: URL?) -> String {
        guard let url, let scheme = url.scheme?.lowercased() else { return "no address" }
        guard let host = url.host else { return scheme + ":" }
        return "\(scheme)://\(host)\(url.port.map { ":\($0)" } ?? "")"
    }

    private static func same(_ scheme: String?, _ host: String?, _ port: Int, as other: URL) -> Bool {
        guard let scheme, let host, let otherHost = other.host else { return false }
        // An IPv6 address may come with its brackets or without.
        let bare = { (host: String) in host.trimmingCharacters(in: CharacterSet(charactersIn: "[]")) }
        return scheme.lowercased() == other.scheme?.lowercased()
            && bare(host).caseInsensitiveCompare(bare(otherHost)) == .orderedSame
            && port == defaultPort(other)
    }

    private static func defaultPort(_ url: URL) -> Int {
        url.port ?? port(0, of: url.scheme)
    }

    /// A port, or the scheme's default when it is 0 (none given).
    private static func port(_ port: Int, of scheme: String?) -> Int {
        port != 0 ? port : (scheme?.lowercased() == "https" ? 443 : 80)
    }
}
