#if DEBUG
import Foundation
import Network

// MEASUREMENT ONLY (#11270, not for merge): the relay spike's small HTTP/1.1 server on Network.framework, for relay B
// (the interface at http://127.0.0.1:PORT) and for the spike's own control endpoint. Keep-alive, chunked replies, a
// request body read only as fast as its reader asks, a reply written only as fast as the socket takes it. Everything
// runs on the main queue, like the scheme handlers of relay A. Debug builds only.

/// One request's head.
struct SpikeHead {
    let method: String
    let target: String
    let version: String
    /// In the order they came, repeated names kept.
    let headers: [(String, String)]

    func value(_ name: String) -> String? {
        headers.first { $0.0.caseInsensitiveCompare(name) == .orderedSame }?.1
    }

    var path: String { String(target.split(separator: "?", maxSplits: 1).first ?? "") }
}

final class SpikeListener {
    let port: UInt16
    private var listener: NWListener?
    private var connections: [ObjectIdentifier: SpikeConnection] = [:]
    private let onRequest: (SpikeConnection, SpikeHead) -> Void
    /// Each state of the listener, for the measurement's log.
    var onState: ((String) -> Void)?
    private(set) var state = "new"

    init(port: UInt16, onRequest: @escaping (SpikeConnection, SpikeHead) -> Void) {
        self.port = port
        self.onRequest = onRequest
    }

    /// Binds 127.0.0.1:port alone (not ::1, not other addresses) and answers ready or the bind's error.
    func start(reuse: Bool, _ done: @escaping (Error?) -> Void) {
        guard let nwPort = NWEndpoint.Port(rawValue: port) else { return done(POSIXError(.EINVAL)) }
        let parameters = NWParameters.tcp
        parameters.allowLocalEndpointReuse = reuse
        parameters.requiredLocalEndpoint = .hostPort(host: .ipv4(.loopback), port: nwPort)
        let listener: NWListener
        do {
            listener = try NWListener(using: parameters)
        } catch {
            return done(error)
        }
        var answered = false
        listener.stateUpdateHandler = { [weak self] state in
            guard let self else { return }
            self.state = "\(state)"
            self.onState?(self.state)
            switch state {
            case .ready:
                if !answered { answered = true; done(nil) }
            case let .failed(error), let .waiting(error):
                if !answered { answered = true; listener.cancel(); done(error) }
            default:
                break
            }
        }
        listener.newConnectionHandler = { [weak self] connection in
            guard let self else { return connection.cancel() }
            let wrapped = SpikeConnection(connection, onRequest: self.onRequest) { [weak self] gone in
                self?.connections[ObjectIdentifier(gone)] = nil
            }
            self.connections[ObjectIdentifier(wrapped)] = wrapped
            wrapped.start()
        }
        self.listener = listener
        listener.start(queue: .main)
    }

    /// Stops listening and, when asked, closes every connection it accepted.
    func stop(closeConnections: Bool) {
        listener?.cancel()
        listener = nil
        if closeConnections {
            connections.values.forEach { $0.close() }
            connections = [:]
        }
    }

    var openConnections: Int { connections.count }

    /// Where each connection stands, for a request that never ends.
    var connectionStates: [[String: Any]] { connections.values.map(\.facts) }
}

/// One accepted connection: requests one after another (keep-alive), each answered before the next is read.
final class SpikeConnection {
    private let connection: NWConnection
    private let onRequest: (SpikeConnection, SpikeHead) -> Void
    private let onClosed: (SpikeConnection) -> Void
    private var buffer = Data()
    private var closed = false
    private var receiving = false

    // The request in progress
    private(set) var head: SpikeHead?
    private var bodyLeft = 0
    private var chunked = false
    private var chunkLeft = 0
    private var chunkState = ChunkState.size
    private(set) var bodyDone = true
    private var bodyReader: ((Data?, Error?) -> Void)?
    private var bodyMax = 256 * 1024

    // The reply in progress
    private var replying = false
    private var replyChunked = false
    private var replyNoBody = false
    private var keepAlive = true
    private var watching = false
    /// Called once when the client goes away before the reply ends.
    var onGone: (() -> Void)?
    private(set) var requests = 0

    private enum ChunkState { case size, data, dataEnd, trailer, done }

    init(_ connection: NWConnection, onRequest: @escaping (SpikeConnection, SpikeHead) -> Void,
         onClosed: @escaping (SpikeConnection) -> Void) {
        self.connection = connection
        self.onRequest = onRequest
        self.onClosed = onClosed
    }

    func start() {
        connection.stateUpdateHandler = { [weak self] state in
            switch state {
            case .failed, .cancelled:
                self?.gone()
            default:
                break
            }
        }
        connection.start(queue: .main)
        readHead()
    }

    func close() {
        guard !closed else { return }
        closed = true
        connection.cancel()
        onClosed(self)
    }

    var facts: [String: Any] {
        ["requests": requests, "target": String(head?.target.prefix(80) ?? ""), "replying": replying,
         "bodyDone": bodyDone, "bodyLeft": bodyLeft, "receiving": receiving, "watching": watching,
         "buffered": buffer.count, "bodyReader": bodyReader != nil, "closed": closed]
    }

    private func gone() {
        guard !closed else { return }
        closed = true
        let reader = bodyReader
        bodyReader = nil
        reader?(nil, POSIXError(.ECONNRESET))
        // A request is open from its head until its reply ends, the wait for the reply's head included: the first run
        // checked only `replying || !bodyDone`, so the core never heard of a fetch aborted before its answer began.
        if head != nil || replying || !bodyDone { onGone?() }
        onGone = nil
        onClosed(self)
    }

    // MARK: Reading

    private func receive(_ then: @escaping (Data?, Bool, Error?) -> Void) {
        guard !closed, !receiving else { return }
        receiving = true
        connection.receive(minimumIncompleteLength: 1, maximumLength: 256 * 1024) { [weak self] data, _, complete, error in
            guard let self else { return }
            self.receiving = false
            then(data, complete, error)
        }
    }

    private func readHead() {
        if let end = buffer.range(of: Data("\r\n\r\n".utf8)) {
            let text = String(decoding: buffer[buffer.startIndex..<end.lowerBound], as: UTF8.self)
            buffer = Data(buffer[end.upperBound...])
            return parsed(text)
        }
        if buffer.count > 64 * 1024 { return refuse(431, "Request Header Fields Too Large") }
        receive { [weak self] data, complete, error in
            guard let self else { return }
            if let data, !data.isEmpty { self.buffer.append(data) }
            if error != nil || (complete && (data?.isEmpty ?? true)) { return self.close() }
            self.readHead()
        }
    }

    private func parsed(_ text: String) {
        var lines = text.components(separatedBy: "\r\n")
        let line = lines.removeFirst().split(separator: " ", omittingEmptySubsequences: true)
        guard line.count == 3 else { return refuse(400, "Bad Request") }
        var headers: [(String, String)] = []
        for raw in lines where !raw.isEmpty {
            guard let colon = raw.firstIndex(of: ":") else { return refuse(400, "Bad Request") }
            headers.append((String(raw[..<colon]), raw[raw.index(after: colon)...].trimmingCharacters(in: .whitespaces)))
        }
        let head = SpikeHead(method: String(line[0]), target: String(line[1]), version: String(line[2]), headers: headers)
        self.head = head
        requests += 1
        chunked = head.value("transfer-encoding")?.lowercased().contains("chunked") ?? false
        bodyLeft = chunked ? 0 : Int(head.value("content-length") ?? "0") ?? 0
        chunkState = .size
        bodyDone = !chunked && bodyLeft == 0
        let connectionHeader = head.value("connection")?.lowercased() ?? ""
        keepAlive = head.version == "HTTP/1.1" ? !connectionHeader.contains("close") : connectionHeader.contains("keep-alive")
        replying = false
        if bodyDone { watch() }
        onRequest(self, head)
    }

    var hasBody: Bool { chunked || bodyLeft > 0 }

    /// The next piece of the request's body, up to `max` bytes, or nil at its end. One call at a time.
    func readBody(max: Int = 256 * 1024, _ deliver: @escaping (Data?, Error?) -> Void) {
        if bodyDone { watch(); return deliver(nil, nil) }
        if closed { return deliver(nil, POSIXError(.ECONNRESET)) }
        if let piece = takeBody(max) { return deliver(piece, nil) }
        if bodyDone { watch(); return deliver(nil, nil) }
        bodyReader = deliver
        bodyMax = max
        // When another receive is still out (a watch), its answer comes back here through watch().
        receive { [weak self] data, complete, error in
            guard let self, let reader = self.bodyReader else { return }
            self.bodyReader = nil
            if let data, !data.isEmpty { self.buffer.append(data) }
            if let error { return reader(nil, error) }
            if complete && (data?.isEmpty ?? true) && self.buffer.isEmpty {
                return reader(nil, POSIXError(.ECONNRESET))
            }
            self.readBody(max: max, reader)
        }
    }

    /// Reads the whole body (the control endpoint's small requests).
    func readAll(_ done: @escaping (Data) -> Void) {
        var body = Data()
        func next() {
            readBody { piece, _ in
                if let piece { body.append(piece); next() } else { done(body) }
            }
        }
        next()
    }

    /// Takes what the buffer holds of the body, decoding chunks.
    private func takeBody(_ max: Int) -> Data? {
        if !chunked {
            guard !buffer.isEmpty, bodyLeft > 0 else { return nil }
            let count = min(bodyLeft, buffer.count, max)
            let piece = Data(buffer.prefix(count))
            buffer = Data(buffer.dropFirst(count))
            bodyLeft -= count
            if bodyLeft == 0 { bodyDone = true }
            return piece
        }
        var out = Data()
        while out.count < max {
            switch chunkState {
            case .size:
                guard let end = buffer.range(of: Data("\r\n".utf8)) else { return out.isEmpty ? nil : out }
                let line = String(decoding: buffer[buffer.startIndex..<end.lowerBound], as: UTF8.self)
                buffer = Data(buffer[end.upperBound...])
                let size = Int(line.split(separator: ";").first.map(String.init)?.trimmingCharacters(in: .whitespaces) ?? "", radix: 16) ?? 0
                chunkLeft = size
                chunkState = size == 0 ? .trailer : .data
            case .data:
                guard !buffer.isEmpty else { return out.isEmpty ? nil : out }
                let count = min(chunkLeft, buffer.count, max - out.count)
                out.append(buffer.prefix(count))
                buffer = Data(buffer.dropFirst(count))
                chunkLeft -= count
                if chunkLeft == 0 { chunkState = .dataEnd }
            case .dataEnd:
                guard buffer.count >= 2 else { return out.isEmpty ? nil : out }
                buffer = Data(buffer.dropFirst(2))
                chunkState = .size
            case .trailer:
                guard let end = buffer.range(of: Data("\r\n".utf8)) else { return out.isEmpty ? nil : out }
                let empty = end.lowerBound == buffer.startIndex
                buffer = Data(buffer[end.upperBound...])
                if empty {
                    chunkState = .done
                    bodyDone = true
                    return out
                }
            case .done:
                return out
            }
        }
        return out
    }

    /// Once the body is in, a receive stays open to hear the client go away while the reply runs.
    private func watch() {
        guard !watching, !closed else { return }
        watching = true
        receive { [weak self] data, complete, error in
            guard let self else { return }
            self.watching = false
            if let data, !data.isEmpty { self.buffer.append(data) }
            if error != nil || (complete && (data?.isEmpty ?? true)) {
                return self.gone()
            }
            if let reader = self.bodyReader {
                self.bodyReader = nil
                return self.readBody(max: self.bodyMax, reader)
            }
            // A pipelined request waits in the buffer until this reply ends; after it, the next head is read.
            if self.replying || self.head != nil { self.watch() } else { self.readHead() }
        }
    }

    // MARK: Writing

    private func refuse(_ status: Int, _ reason: String) {
        keepAlive = false
        let text = "HTTP/1.1 \(status) \(reason)\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
        connection.send(content: Data(text.utf8), completion: .contentProcessed { [weak self] _ in self?.close() })
    }

    /// Starts the reply. A Content-Length from the caller keeps the reply's length; otherwise it is chunked.
    func startReply(status: Int, reason: String, headers: [(String, String)]) {
        guard !closed, let head else { return }
        replying = true
        let hopByHop: Set<String> = ["connection", "transfer-encoding", "keep-alive"]
        var lines = ["HTTP/1.1 \(status) \(reason.isEmpty ? Self.reason(status) : reason)"]
        var hasLength = false
        for (name, value) in headers where !hopByHop.contains(name.lowercased()) {
            if name.lowercased() == "content-length" { hasLength = true }
            lines.append("\(name): \(value)")
        }
        replyNoBody = head.method == "HEAD" || status == 204 || status == 304 || (100..<200).contains(status)
        replyChunked = !replyNoBody && !hasLength
        if replyChunked { lines.append("Transfer-Encoding: chunked") }
        if !bodyDone { keepAlive = false }
        lines.append(keepAlive ? "Connection: keep-alive" : "Connection: close")
        let text = lines.joined(separator: "\r\n") + "\r\n\r\n"
        connection.send(content: Data(text.utf8), completion: .contentProcessed { _ in })
    }

    /// One piece of the reply; `sent` runs once the system has taken it.
    func write(_ data: Data, sent: @escaping () -> Void) {
        guard !closed, !replyNoBody else { return sent() }
        var out = data
        if replyChunked {
            out = Data((String(data.count, radix: 16) + "\r\n").utf8)
            out.append(data)
            out.append(Data("\r\n".utf8))
        }
        connection.send(content: out, completion: .contentProcessed { _ in sent() })
    }

    /// Ends the reply, then reads the next request or closes.
    func finishReply() {
        guard !closed else { return }
        if replyChunked { connection.send(content: Data("0\r\n\r\n".utf8), completion: .contentProcessed { _ in }) }
        replying = false
        onGone = nil
        head = nil
        if keepAlive && bodyDone {
            readHead()
        } else {
            connection.send(content: nil, contentContext: .finalMessage, isComplete: true,
                            completion: .contentProcessed { [weak self] _ in self?.close() })
        }
    }

    /// A whole reply at once.
    func reply(status: Int, headers: [(String, String)], body: Data) {
        startReply(status: status, reason: "", headers: headers + [("Content-Length", String(body.count))])
        if body.isEmpty { return finishReply() }
        write(body) { [weak self] in self?.finishReply() }
    }

    /// Ends the connection in the middle of a reply.
    func abort() { close() }

    static func reason(_ status: Int) -> String {
        switch status {
        case 200: return "OK"
        case 204: return "No Content"
        case 206: return "Partial Content"
        case 301: return "Moved Permanently"
        case 302: return "Found"
        case 303: return "See Other"
        case 304: return "Not Modified"
        case 307: return "Temporary Redirect"
        case 400: return "Bad Request"
        case 401: return "Unauthorized"
        case 403: return "Forbidden"
        case 404: return "Not Found"
        case 500: return "Internal Server Error"
        case 501: return "Not Implemented"
        case 502: return "Bad Gateway"
        default: return "Status"
        }
    }
}
#endif
