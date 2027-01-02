import Foundation
import Network
import Security

/// Why a request or a lookup failed: a code the core reads, where its contract lists one, and a message.
struct HostHttpFailure: Error {
    let code: String?
    let message: String

    init(_ code: String?, _ message: String) {
        self.code = code
        self.message = message
    }
}

/// An IP address. An IPv4 address written as an IPv6 one (::ffff:1.2.3.4) is the IPv4 address, as it is to
/// NWConnection and to the core.
struct IPAddress: Equatable {
    /// 4 bytes or 16.
    let bytes: Data

    /// From the 4 or 16 bytes of an address.
    init(bytes: Data) {
        let isMapped = bytes.count == 16 && bytes.prefix(12).elementsEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 255])
        self.bytes = isMapped ? Data(bytes.suffix(4)) : bytes
    }

    /// From an address in any of its standard forms, without brackets or a zone; nil for any other text.
    init?(_ text: String) {
        // inet_pton takes a zone on Apple's systems.
        guard !text.utf8.contains(UInt8(ascii: "%")) else { return nil }
        var room = Data(count: 16)
        if room.withUnsafeMutableBytes({ inet_pton(AF_INET, text, $0.baseAddress) }) == 1 {
            self.init(bytes: Data(room.prefix(4)))
        } else if room.withUnsafeMutableBytes({ inet_pton(AF_INET6, text, $0.baseAddress) }) == 1 {
            self.init(bytes: room)
        } else {
            return nil
        }
    }

    init?(_ endpoint: NWEndpoint?) {
        guard case let .hostPort(host, _)? = endpoint else { return nil }
        switch host {
        case let .ipv4(address): self.init(bytes: address.rawValue)
        case let .ipv6(address): self.init(bytes: address.rawValue)
        default: return nil
        }
    }

    var isIPv6: Bool { bytes.count == 16 }

    var host: NWEndpoint.Host {
        if let address = IPv4Address(bytes) { return .ipv4(address) }
        return .ipv6(IPv6Address(bytes)!)
    }

    var text: String {
        var room = [CChar](repeating: 0, count: Int(INET6_ADDRSTRLEN))
        _ = bytes.withUnsafeBytes { inet_ntop(isIPv6 ? AF_INET6 : AF_INET, $0.baseAddress, &room, socklen_t(room.count)) }
        return String(cString: room)
    }
}

/// One request of the core as the bytes that go out. The page is the app's own, but here its text becomes HTTP: what
/// could end a line early, or is not valid where it stands, is refused before anything connects.
struct HostHttpRequest {
    let isSecure: Bool
    /// The URL's host, without the brackets of an IPv6 address.
    let host: String
    let port: UInt16
    let isHead: Bool
    /// The request line and the headers, with the empty line that ends them.
    let head: Data
    let body: Data?

    /// `url` is as the page's URL object writes it, so its path and query go out as they are.
    init(url: String, method: String, headers: [[String]], body: Data?) throws {
        let secure = url.hasPrefix("https://")
        guard secure || url.hasPrefix("http://") else { throw HostHttpFailure(nil, "The address is not an http or https URL") }
        let rest = url.utf8.dropFirst(secure ? 8 : 7)
        let authority = rest.prefix { !"/?#".utf8.contains($0) }
        // A name and password in the URL are not sent, as by Android's app.
        let place = authority.lastIndex(of: UInt8(ascii: "@")).map { authority[authority.index(after: $0)...] } ?? authority
        let target = rest.dropFirst(authority.count).prefix { $0 != UInt8(ascii: "#") }
        guard target.allSatisfy({ $0 > 32 && $0 < 127 }) else {
            throw HostHttpFailure(nil, "The address has a character that a URL does not hold")
        }

        // An IPv6 address stands in brackets, with colons of its own.
        let isBracketed = place.first == UInt8(ascii: "[")
        let end = place.firstIndex(of: UInt8(ascii: isBracketed ? "]" : ":")) ?? place.endIndex
        let name = place[..<end].dropFirst(isBracketed ? 1 : 0)
        let port = place[end...].dropFirst(isBracketed ? 1 : 0)
        host = String(decoding: name, as: UTF8.self)
        guard isBracketed ? end < place.endIndex && host.contains(":") && IPAddress(host) != nil : Self.isName(host) else {
            throw HostHttpFailure(nil, "The address has no valid host")
        }
        let digits = port.dropFirst()
        guard port.isEmpty || (port.first == UInt8(ascii: ":") && digits.allSatisfy(HttpReply.isDigit)),
              let number = port.isEmpty ? (secure ? 443 : 80) : UInt16(String(decoding: digits, as: UTF8.self)), number > 0
        else { throw HostHttpFailure(nil, "The address has no valid port") }
        isSecure = secure
        self.port = number

        // CONNECT has another form and TRACE sends the headers back; fetch refuses both.
        guard !method.isEmpty, method.utf8.allSatisfy(HttpReply.isToken), !["CONNECT", "TRACE"].contains(method.uppercased()) else {
            throw HostHttpFailure(nil, "The request's method is not one the app sends")
        }
        isHead = method == "HEAD"

        var head = Data()
        func write(_ text: String) { head.append(contentsOf: text.utf8) }
        write("\(method) ")
        if target.first != UInt8(ascii: "/") { write("/") }
        head.append(contentsOf: target)
        write(" HTTP/1.1\r\nHost: ")
        head.append(contentsOf: place)
        write("\r\n")
        for pair in headers {
            guard pair.count == 2, !pair[0].isEmpty, pair[0].utf8.allSatisfy(HttpReply.isToken) else {
                throw HostHttpFailure(nil, "A header of the request has no valid name")
            }
            // HTTP's own, which the app writes from the URL and the body.
            if ["host", "connection", "content-length", "transfer-encoding"].contains(pair[0].lowercased()) { continue }
            write("\(pair[0]): ")
            // One byte a character, as Node's fetch sends it.
            for scalar in pair[1].unicodeScalars {
                guard let byte = UInt8(exactly: scalar.value), HttpReply.isText(byte) else {
                    throw HostHttpFailure(nil, "A header of the request has a character that HTTP does not carry")
                }
                head.append(byte)
            }
            write("\r\n")
        }
        if let length = body?.count ?? (["POST", "PUT", "PATCH"].contains(method) ? 0 : nil) { write("Content-Length: \(length)\r\n") }
        write("Connection: close\r\n\r\n")
        self.head = head
        self.body = body
    }

    /// Whether the text may be a host's name in a URL. Anything else never reaches the resolver.
    static func isName(_ text: String) -> Bool {
        !text.isEmpty && text.utf8.count <= 254
            && text.utf8.allSatisfy { HttpReply.isLetterOrDigit($0) || "-._".utf8.contains($0) }
    }
}

/// One HTTP exchange on a connection of its own: HTTP/1.1 over an NWConnection, with TLS for https. Every method and
/// every answer is on `queue`.
///
/// URLSession cannot do this: it looks the URL's name up itself and tells the address it reached only at the end. Here
/// the connection goes to `connectTo` and nowhere else, the request leaves only once the connection is seen to be
/// there, and the certificate is checked against the URL's name.
///
/// ponytail: one connection for each exchange, closed at its end. Every request pays for connecting, and over https for
/// the TLS handshake too: two round trips to a server with TLS 1.3 before the request leaves. To save them, keep an
/// idle connection for a few seconds under its scheme, name, port and address, as Android's OkHttp does.
final class HostHttpExchange {
    /// The app's one time limit, from the start to a connection that is ready, the lookup and the TLS handshake
    /// included, as in Node's fetch.
    private static let connectSeconds = 10.0
    /// The most bytes of one read, and so of one piece of a reply.
    private static let pieceSize = 64 << 10

    typealias Answer = (Result<HttpReply.Head, HostHttpFailure>) -> Void
    /// The next piece of the body, or nil at its end.
    typealias Piece = (Result<Data?, HostHttpFailure>) -> Void

    private let request: HostHttpRequest
    private let connectTo: IPAddress?
    private let anchors: [SecCertificate]
    private let queue: DispatchQueue
    private var connection: NWConnection!
    private var reply: HttpReply
    /// Waits for the status line and the headers.
    private var answer: Answer?
    /// Waits for the next piece of the body: the page asked for it.
    private var piece: Piece?
    /// Whether the connection was ready and the request went out.
    private var isSent = false
    private var isOver = false
    /// The address at the other end, from the moment the request goes out.
    private var reached: IPAddress?
    private var isLocalNetworkOff = false
    /// What is wrong with the server's certificate.
    private var certificate: String?
    /// How the connection failed, and whether everything that came before has been read.
    private var failure: HostHttpFailure?
    private var isRead = false

    init(_ request: HostHttpRequest, connectTo: IPAddress?, anchors: [SecCertificate], context: NWParameters.PrivacyContext, queue: DispatchQueue) {
        self.request = request
        self.connectTo = connectTo
        self.anchors = anchors
        self.queue = queue
        reply = HttpReply(isHead: request.isHead)
        let tcp = NWProtocolTCP.Options()
        tcp.noDelay = true
        let parameters = NWParameters(tls: request.isSecure ? tls() : nil, tcp: tcp)
        // Without this a proxy goes first, and with it one may still go last: `send` refuses that.
        parameters.preferNoProxies = true
        parameters.setPrivacyContext(context)
        let host = (connectTo ?? IPAddress(request.host))?.host ?? .name(request.host, nil)
        connection = NWConnection(host: host, port: NWEndpoint.Port(rawValue: request.port)!, using: parameters)
    }

    /// Connects and sends the request. `answer` gets the status and the headers once they are in, or why none came.
    func start(_ answer: @escaping Answer) {
        self.answer = answer
        connection.stateUpdateHandler = { [weak self] in self?.changed($0) }
        connection.start(queue: queue)
        queue.asyncAfter(deadline: .now() + Self.connectSeconds) { [weak self] in
            guard let self, !isSent else { return }
            finish(isLocalNetworkOff ? .localNetworkOff : HostHttpFailure("UND_ERR_CONNECT_TIMEOUT", "The server did not answer the app's connection in time"))
        }
    }

    /// Whether `read` may be called: the answer is in, and no piece is on its way.
    var hasBodyToRead: Bool { !isOver && answer == nil && piece == nil }

    /// Asks for the next piece of the body. The connection is read only then, so a reply that is read slowly waits in
    /// the server and in the socket.
    func read(_ piece: @escaping Piece) {
        self.piece = piece
        goOn()
    }

    /// Stops the exchange at any stage and closes its connection.
    func cancel() {
        finish(HostHttpFailure(nil, "The request was stopped"))
    }

    private func finish(_ failure: HostHttpFailure?) {
        guard !isOver else { return }
        isOver = true
        // A stopped connection closes at once, without a farewell to the server.
        if failure == nil { connection.cancel() } else { connection.forceCancel() }
        self.failure = failure
        let (answer, piece) = (answer, piece)
        (self.answer, self.piece) = (nil, nil)
        guard let failure else { return }
        answer?(.failure(failure))
        piece?(.failure(failure))
    }

    // MARK: The connection

    private func changed(_ state: NWConnection.State) {
        guard !isOver else { return }
        switch state {
        case .ready:
            if !isSent { connection.requestEstablishmentReport(queue: queue) { [weak self] in self?.send($0) } }
        case let .waiting(error):
            // A connection that waits would try again by itself for ever. The one that may is one the person has yet to
            // allow: iOS asks about the local network when the first such connection starts, says no meanwhile, and lets
            // it through after a yes. Nothing tells that question from an earlier no, so the time limit ends both.
            if connection.currentPath?.unsatisfiedReason == .localNetworkDenied || error == .dns(-65570) {
                isLocalNetworkOff = true
            } else {
                failed(error)
            }
        case let .failed(error):
            failed(error)
        default:
            break
        }
    }

    private func failed(_ error: NWError) {
        // Once the request is out, what the server answered before the connection failed is still read first.
        guard !isSent else { return failure = failure ?? HostHttpFailure(error, isConnected: true) }
        if let certificate { return finish(HostHttpFailure(nil, "The server's certificate was refused: \(certificate)")) }
        // Without a network no name is looked up, whatever the connection says.
        if connection.currentPath?.status == .unsatisfied, connectTo == nil, IPAddress(request.host) == nil {
            return finish(HostHttpFailure("EAI_AGAIN", "The name could not be looked up: no network"))
        }
        finish(HostHttpFailure(error, isConnected: false))
    }

    /// Sends the request, if the connection is where it should be.
    private func send(_ report: NWConnection.EstablishmentReport?) {
        guard !isOver, !isSent else { return }
        reached = IPAddress(connection.currentPath?.remoteEndpoint)
        guard report?.usedProxy == false else {
            return finish(HostHttpFailure(nil, "The connection would go through a proxy, which the app does not use"))
        }
        guard let reached, connectTo == nil || reached == connectTo else {
            return finish(HostHttpFailure(nil, "The connection reached \(reached?.text ?? "no address the app can tell"), not the address it was given"))
        }
        isSent = true
        connection.batch {
            // A failed write shows in the read below, after what the server may have answered before it.
            connection.send(content: request.head, completion: .contentProcessed { _ in })
            if let body = request.body, !body.isEmpty { connection.send(content: body, completion: .contentProcessed { _ in }) }
        }
        goOn()
    }

    /// Gives what waits for the answer or a piece what is there, or reads the connection on. Nothing reads it while
    /// nothing waits.
    private func goOn() {
        do {
            if let answer {
                if var head = try reply.head() {
                    head.reachedAddress = reached?.text
                    self.answer = nil
                    if !head.body { finish(nil) }
                    return answer(.success(head))
                }
            } else if let piece {
                switch try reply.piece() {
                case let .piece(data):
                    self.piece = nil
                    return piece(.success(data))
                case .end:
                    self.piece = nil
                    finish(nil)
                    return piece(.success(nil))
                case .more:
                    break
                }
            } else {
                return
            }
        } catch {
            return finish(error as? HostHttpFailure)
        }
        if isRead { return finish(failure) }
        connection.receive(minimumIncompleteLength: 1, maximumLength: Self.pieceSize) { [weak self] data, _, isComplete, error in
            guard let self, !isOver else { return }
            if let data { reply.add(data) }
            if let error {
                failure = failure ?? HostHttpFailure(error, isConnected: true)
                isRead = true
            } else if isComplete {
                reply.ended = true
            }
            goOn()
        }
    }

    // MARK: TLS

    /// TLS for the URL's name, whatever address the connection goes to: the name the server is told, and the name its
    /// certificate has to be for by the system's trust store.
    private func tls() -> NWProtocolTLS.Options {
        let options = NWProtocolTLS.Options()
        let security = options.securityProtocolOptions
        // A name may end in a dot in a URL, but not in a certificate.
        let name = request.host.hasSuffix(".") ? String(request.host.dropLast()) : request.host
        // An address is not told to the server (RFC 6066), only looked for in its certificate.
        if IPAddress(name) == nil { sec_protocol_options_set_tls_server_name(security, name) }
        sec_protocol_options_add_tls_application_protocol(security, "http/1.1")
        sec_protocol_options_set_min_tls_protocol_version(security, .TLSv12)
        // The system keeps TLS sessions by address and port, not by name, and checks no certificate when it takes one
        // up again: a request for another name at the same address would go through unchecked. So no session is kept.
        sec_protocol_options_set_tls_resumption_enabled(security, false)
        sec_protocol_options_set_tls_tickets_enabled(security, false)
        sec_protocol_options_set_verify_block(security, { [weak self] _, trust, done in
            guard let self else { return done(false) }
            let trust = sec_trust_copy_ref(trust).takeRetainedValue()
            SecTrustSetPolicies(trust, SecPolicyCreateSSL(true, name as CFString))
            if !anchors.isEmpty {
                SecTrustSetAnchorCertificates(trust, anchors as CFArray)
                SecTrustSetAnchorCertificatesOnly(trust, false)
            }
            let asked = SecTrustEvaluateAsyncWithError(trust, queue) { [weak self] _, isTrusted, error in
                if !isTrusted { self?.certificate = error.map { CFErrorCopyDescription($0) as String } ?? "it is not trusted" }
                done(isTrusted)
            }
            if asked != errSecSuccess { done(false) }
        }, queue)
        return options
    }
}

private extension HostHttpFailure {
    static let localNetworkOff = HostHttpFailure(
        "EHOSTUNREACH",
        "Marinara Engine may not reach devices on your local network. Allow it in Settings, under Privacy & Security, Local Network, and try again.")

    /// What a connection reports, with the codes Node gives. `isConnected`: the request was already out.
    init(_ error: NWError, isConnected: Bool) {
        switch error {
        case let .posix(code):
            let name: String
            switch code {
            case .ECONNREFUSED: name = "ECONNREFUSED"
            // The system ends a connection of an app it had suspended with ECONNABORTED or ENOTCONN.
            case .ECONNRESET, .EPIPE, .ECONNABORTED, .ENOTCONN: name = "ECONNRESET"
            case .ENETUNREACH, .ENETDOWN: name = "ENETUNREACH"
            case .EHOSTUNREACH, .EHOSTDOWN: name = "EHOSTUNREACH"
            case .ETIMEDOUT where !isConnected: name = "UND_ERR_CONNECT_TIMEOUT"
            default: name = "UND_ERR_SOCKET"
            }
            self.init(name, "\(isConnected ? "The connection failed" : "The app could not connect"): \(String(cString: strerror(code.rawValue)))")
        case let .dns(code):
            // kDNSServiceErr_NoSuchName and kDNSServiceErr_NoSuchRecord: the resolver answered, and has no address.
            self.init(code == -65538 || code == -65554 ? "ENOTFOUND" : "EAI_AGAIN", "The name could not be looked up (\(code))")
        case let .tls(status):
            // errSSLClosedNoNotify and errSSLClosedAbort: the server left in the middle of the handshake.
            let isClosed = status == errSSLClosedNoNotify || status == errSSLClosedAbort
            let reason = SecCopyErrorMessageString(status, nil) as String? ?? "error \(status)"
            self.init(isClosed ? "ECONNRESET" : isConnected ? "UND_ERR_SOCKET" : nil, "The secure connection failed: \(reason)")
        default:
            self.init("UND_ERR_SOCKET", "The connection failed")
        }
    }
}

/// The app's HTTP for the core, to the contract at the top of packages/server/src/platform-web/host-http.ts. Nothing
/// here writes to a log, and the system writes nothing about these connections either.
final class HostHttp {
    private let queue: DispatchQueue
    private let anchors: [SecCertificate]
    /// The system's resolver blocks its thread.
    private let lookups = DispatchQueue(label: "net.marinaraengine.app.http.lookups", qos: .userInitiated, attributes: .concurrent)
    private let context: NWParameters.PrivacyContext = {
        let context = NWParameters.PrivacyContext(description: "net.marinaraengine.app.http")
        context.disableLogging()
        return context
    }()

    /// `anchors`: authorities to trust besides the system's, for a check. The app gives none.
    init(anchors: [SecCertificate], queue: DispatchQueue) {
        self.anchors = anchors
        self.queue = queue
    }

    func exchange(_ request: HostHttpRequest, connectTo: IPAddress?) -> HostHttpExchange {
        HostHttpExchange(request, connectTo: connectTo, anchors: anchors, context: context, queue: queue)
    }

    /// The name's addresses as the system's resolver gives them, in its order; none for a name that has none.
    func resolve(_ name: String, _ done: @escaping (Result<[IPAddress], HostHttpFailure>) -> Void) {
        guard HostHttpRequest.isName(name) else { return done(.success([])) }
        lookups.async { [queue] in
            var hints = addrinfo()
            hints.ai_socktype = SOCK_STREAM
            var first: UnsafeMutablePointer<addrinfo>?
            let result = getaddrinfo(name, nil, &hints, &first)
            defer { freeaddrinfo(first) }
            if result == 0 {
                let addresses = sequence(first: first, next: { $0?.pointee.ai_next }).compactMap { $0.flatMap(Self.address) }
                return queue.async { done(.success(addresses)) }
            }
            guard result == EAI_NONAME || result == EAI_NODATA else {
                let reason = String(cString: gai_strerror(result))
                return queue.async { done(.failure(HostHttpFailure("EAI_AGAIN", "The name could not be looked up: \(reason)"))) }
            }
            // The resolver says the same for a name that does not exist and on a phone without a network. A monitor
            // tells the network's state once, as soon as it starts.
            let monitor = NWPathMonitor()
            monitor.pathUpdateHandler = { path in
                monitor.pathUpdateHandler = nil
                monitor.cancel()
                done(path.status == .unsatisfied
                    ? .failure(HostHttpFailure("EAI_AGAIN", "The name could not be looked up: no network"))
                    : .success([]))
            }
            monitor.start(queue: queue)
        }
    }

    private static func address(_ entry: UnsafeMutablePointer<addrinfo>) -> IPAddress? {
        guard let address = entry.pointee.ai_addr else { return nil }
        let raw = UnsafeRawPointer(address)
        switch entry.pointee.ai_family {
        case AF_INET: return withUnsafeBytes(of: raw.load(as: sockaddr_in.self).sin_addr) { IPAddress(bytes: Data($0)) }
        case AF_INET6: return withUnsafeBytes(of: raw.load(as: sockaddr_in6.self).sin6_addr) { IPAddress(bytes: Data($0)) }
        default: return nil
        }
    }
}
