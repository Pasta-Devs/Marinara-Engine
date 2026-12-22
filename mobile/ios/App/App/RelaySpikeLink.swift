#if DEBUG
import Foundation
import WebKit

// MEASUREMENT ONLY (#11270, not for merge): how the relay spike's app talks to the stand-in core page
// (mobile/relay-spike-ios/web/), which runs at marinara-core://app in a web view of its own. Debug builds only.
//
// The page opens GET marinara-core://app/link/down, a reply that never ends, and the app writes frames into it. The
// page sends its frames up with POST marinara-core://app/link/up, one at a time. A frame is
//   u32 length of what follows (little-endian), u8 kind, u32 exchange id, payload.
// Down: 1 request head (JSON), 2 request body piece, 3 request body end, 4 reply credits (JSON {n}), 5 cancel (JSON),
// 6 ping (JSON). Up: 11 hello (JSON), 12 reply head (JSON), 13 reply piece, 14 reply end, 15 reply error (JSON),
// 16 body pieces taken (JSON {n}), 17 event (JSON). A reply piece goes up only while the page holds a credit, and the
// app hands a credit back once the relay has passed the piece on, so a slow reader holds the core page back.

/// Where a relay sends a reply.
protocol SpikeSink: AnyObject {
    func head(status: Int, reason: String, headers: [(String, String)], hasBody: Bool)
    func piece(_ data: Data, sent: @escaping () -> Void)
    func end()
    func fail(_ message: String)
}

/// A request body the relay reads piece by piece.
protocol SpikeBody: AnyObject {
    func next(_ deliver: @escaping (Data?, Error?) -> Void)
}

/// A body the relay already holds whole (relay A).
final class SpikeDataBody: SpikeBody {
    private var data: Data
    private let piece: Int

    init(_ data: Data, piece: Int = 256 * 1024) {
        self.data = data
        self.piece = piece
    }

    func next(_ deliver: @escaping (Data?, Error?) -> Void) {
        if data.isEmpty { return deliver(nil, nil) }
        let part = Data(data.prefix(piece))
        data = Data(data.dropFirst(part.count))
        deliver(part, nil)
    }
}

final class SpikeExchange {
    let id: UInt32
    let sink: SpikeSink
    let body: SpikeBody?
    var piecesOut = 0
    var reading = false
    var bodyEnded = false
    // Where an exchange stands, for a request that never ends (the first run lost one in each relay).
    var method = ""
    var url = ""
    let startedAt = RelaySpike.now()
    var bodyPiecesSent = 0
    var replyHeadAt: Double = 0
    var replyPieces = 0
    var lastAt: Double = 0

    init(id: UInt32, sink: SpikeSink, body: SpikeBody?) {
        self.id = id
        self.sink = sink
        self.body = body
    }

    var facts: [String: Any] {
        let now = RelaySpike.now()
        return ["id": Int(id), "method": method, "url": String(url.suffix(80)), "ageMs": (now - startedAt).rounded(),
                "hasBody": body != nil, "bodyPiecesSent": bodyPiecesSent, "bodyEnded": bodyEnded,
                "piecesOut": piecesOut, "replyHeadMs": replyHeadAt > 0 ? (replyHeadAt - startedAt).rounded() : -1,
                "replyPieces": replyPieces, "quietMs": lastAt > 0 ? (now - lastAt).rounded() : -1]
    }
}

enum SpikeFrame {
    static func make(_ kind: UInt8, _ id: UInt32, _ payload: Data) -> Data {
        var out = Data(capacity: 9 + payload.count)
        var length = UInt32(5 + payload.count).littleEndian
        var exchange = id.littleEndian
        withUnsafeBytes(of: &length) { out.append(contentsOf: $0) }
        out.append(kind)
        withUnsafeBytes(of: &exchange) { out.append(contentsOf: $0) }
        out.append(payload)
        return out
    }

    static func json(_ value: Any) -> Data {
        (try? JSONSerialization.data(withJSONObject: value)) ?? Data("{}".utf8)
    }

    /// Splits a run of frames. Stops at a frame cut short.
    static func parse(_ data: Data) -> [(UInt8, UInt32, Data)] {
        var frames: [(UInt8, UInt32, Data)] = []
        let bytes = [UInt8](data)
        var at = 0
        func u32(_ index: Int) -> UInt32 {
            UInt32(bytes[index]) | UInt32(bytes[index + 1]) << 8 | UInt32(bytes[index + 2]) << 16
                | UInt32(bytes[index + 3]) << 24
        }
        while at + 4 <= bytes.count {
            let length = Int(u32(at))
            guard length >= 5, at + 4 + length <= bytes.count else { break }
            let kind = bytes[at + 4]
            let id = u32(at + 5)
            frames.append((kind, id, Data(bytes[(at + 9)..<(at + 4 + length)])))
            at += 4 + length
        }
        return frames
    }
}

final class CoreLink {
    /// The app's log of what happened, for the measurement.
    var note: (String, [String: Any]) -> Void = { _, _ in }
    weak var coreWebView: WKWebView?
    private(set) var downMode: String
    private var down: WKURLSchemeTask?
    private var outbox = Data()
    private var flushQueued = false
    private var exchanges: [UInt32: SpikeExchange] = [:]
    private var nextID: UInt32 = 1
    private(set) var ready = false
    private(set) var readyAt: Double = 0
    private var fallbackTimer: Timer?
    let bodyWindow = 4
    let replyWindow = 16
    private(set) var framesDown = 0
    private(set) var framesUp = 0

    init(downMode: String) {
        self.downMode = downMode
    }

    var open: Int { exchanges.count }

    /// The exchanges open for longer than five seconds.
    var stale: [[String: Any]] { exchangesOpen(longerThan: 5000).prefix(20).map(\.facts) }

    func exchangesOpen(longerThan ms: Double) -> [SpikeExchange] {
        let now = RelaySpike.now()
        return exchanges.values.filter { now - $0.startedAt > ms }.sorted { $0.id < $1.id }
    }

    // MARK: Exchanges

    /// Passes one request to the core page. Returns its id.
    @discardableResult
    func start(method: String, url: String, headers: [(String, String)], via: String, sink: SpikeSink,
               body: SpikeBody?, extra: [String: Any] = [:]) -> UInt32 {
        let id = nextID
        nextID &+= 1
        let exchange = SpikeExchange(id: id, sink: sink, body: body)
        exchange.method = method
        exchange.url = url
        exchanges[id] = exchange
        var head: [String: Any] = [
            "method": method, "url": url, "headers": headers.map { [$0.0, $0.1] }, "via": via,
            "body": body != nil, "at": RelaySpike.now(), "window": replyWindow,
        ]
        extra.forEach { head[$0.key] = $0.value }
        send(1, id, SpikeFrame.json(head))
        pump(exchange)
        return id
    }

    func cancel(_ id: UInt32, why: String) {
        guard exchanges.removeValue(forKey: id) != nil else { return }
        send(5, id, SpikeFrame.json(["why": why, "at": RelaySpike.now()]))
    }

    private func pump(_ exchange: SpikeExchange) {
        guard let body = exchange.body, !exchange.bodyEnded, !exchange.reading,
              exchange.piecesOut < bodyWindow, exchanges[exchange.id] != nil
        else { return }
        exchange.reading = true
        body.next { [weak self] data, error in
            guard let self else { return }
            exchange.reading = false
            guard self.exchanges[exchange.id] != nil else { return }
            if let data {
                exchange.piecesOut += 1
                exchange.bodyPiecesSent += 1
                self.send(2, exchange.id, data)
                self.pump(exchange)
            } else if error != nil {
                self.note("bodyBroke", ["id": Int(exchange.id)])
                self.cancel(exchange.id, why: "body broke")
            } else {
                exchange.bodyEnded = true
                self.send(3, exchange.id, Data())
            }
        }
    }

    /// Fails every request in flight: the core page went away.
    func failAll(_ why: String) {
        let all = exchanges.values
        exchanges = [:]
        all.forEach { $0.sink.fail(why) }
        if !all.isEmpty { note("failedInFlight", ["count": all.count, "why": why]) }
    }

    // MARK: Down

    func openDown(_ task: WKURLSchemeTask) {
        if let old = down { old.didFinish() }
        down = task
        let response = HTTPURLResponse(url: task.request.url!, statusCode: 200, httpVersion: "HTTP/1.1",
                                       headerFields: ["Content-Type": "application/octet-stream", "Cache-Control": "no-store"])!
        task.didReceive(response)
        note("downOpened", ["mode": downMode])
        send(6, 0, SpikeFrame.json(["at": RelaySpike.now(), "mode": downMode]))
        fallbackTimer?.invalidate()
        if downMode == "scheme" {
            fallbackTimer = Timer.scheduledTimer(withTimeInterval: 5, repeats: false) { [weak self] _ in
                guard let self, !self.ready else { return }
                // The page never answered the ping that went down the scheme's reply: carry the frames down with
                // script calls instead.
                self.downMode = "eval"
                self.note("downlinkFallback", ["to": "eval"])
                self.send(6, 0, SpikeFrame.json(["at": RelaySpike.now(), "mode": "eval"]))
            }
        }
        flush()
    }

    func stopped(_ task: WKURLSchemeTask) {
        guard let down, down === task else { return }
        self.down = nil
        ready = false
        outbox = Data()
        note("downClosed", [:])
        failAll("the core page's link closed")
    }

    /// The core page's process ended or the page reloads.
    func reset(_ why: String) {
        down = nil
        ready = false
        outbox = Data()
        failAll(why)
    }

    private func send(_ kind: UInt8, _ id: UInt32, _ payload: Data) {
        framesDown += 1
        outbox.append(SpikeFrame.make(kind, id, payload))
        guard !flushQueued else { return }
        flushQueued = true
        DispatchQueue.main.async { [weak self] in
            self?.flushQueued = false
            self?.flush()
        }
    }

    private func flush() {
        guard !outbox.isEmpty else { return }
        if downMode == "eval" {
            guard let web = coreWebView else { return }
            let data = outbox
            outbox = Data()
            web.callAsyncJavaScript("window.__linkTake && window.__linkTake(data); return null",
                                    arguments: ["data": data.base64EncodedString()], in: nil, in: .page) { _ in }
            return
        }
        guard let down else { return }
        let data = outbox
        outbox = Data()
        down.didReceive(data)
    }

    // MARK: Up

    func up(_ data: Data) {
        for (kind, id, payload) in SpikeFrame.parse(data) {
            framesUp += 1
            let object = { (try? JSONSerialization.jsonObject(with: payload)) as? [String: Any] ?? [:] }
            switch kind {
            case 11:
                ready = true
                readyAt = RelaySpike.now()
                fallbackTimer?.invalidate()
                note("coreHello", object())
            case 12:
                guard let exchange = exchanges[id] else { continue }
                exchange.replyHeadAt = RelaySpike.now()
                exchange.lastAt = exchange.replyHeadAt
                let json = object()
                let headers = (json["headers"] as? [[String]] ?? []).compactMap { pair -> (String, String)? in
                    pair.count == 2 ? (pair[0], pair[1]) : nil
                }
                exchange.sink.head(status: json["status"] as? Int ?? 500, reason: json["statusText"] as? String ?? "",
                                   headers: headers, hasBody: json["body"] as? Bool ?? false)
                if !(json["body"] as? Bool ?? false) { exchanges[id] = nil }
            case 13:
                guard let exchange = exchanges[id] else { continue }
                exchange.replyPieces += 1
                exchange.lastAt = RelaySpike.now()
                exchange.sink.piece(payload) { [weak self] in
                    guard let self, self.exchanges[id] != nil else { return }
                    self.send(4, id, SpikeFrame.json(["n": 1]))
                }
            case 14:
                exchanges.removeValue(forKey: id)?.sink.end()
            case 15:
                let message = object()["message"] as? String ?? "error"
                exchanges.removeValue(forKey: id)?.sink.fail(message)
            case 16:
                guard let exchange = exchanges[id] else { continue }
                exchange.piecesOut = max(0, exchange.piecesOut - (object()["n"] as? Int ?? 1))
                pump(exchange)
            case 17:
                let json = object()
                note(json["t"] as? String ?? "coreEvent", json)
            default:
                note("unknownFrame", ["kind": Int(kind)])
            }
        }
    }
}

/// The core page's own scheme, marinara-core://app: its files (copied into debug builds from
/// mobile/relay-spike-ios/web/), the link, the pass-through to the Engine on the runner, and the byte-channel bench.
final class CoreScheme: NSObject, WKURLSchemeHandler {
    let link: CoreLink
    let pass: SpikePassThrough
    var note: (String, [String: Any]) -> Void = { _, _ in }
    /// The tasks WebKit stopped, held so that a new task cannot take a stopped one's address (and its identifier):
    /// with a set of identifiers alone, a later task at a reused address would count as stopped and get no answer.
    private var stopped: [ObjectIdentifier: WKURLSchemeTask] = [:]
    private(set) var benchUpBytes = 0
    static let patternMiB: Data = Data((0..<(1 << 20)).map { UInt8(truncatingIfNeeded: $0 &* 7 &+ 3) })

    init(link: CoreLink, engine: String) {
        self.link = link
        pass = SpikePassThrough(engine: engine)
        super.init()
    }

    func alive(_ task: WKURLSchemeTask) -> Bool { stopped[ObjectIdentifier(task as AnyObject)] == nil }

    static func body(of request: URLRequest) -> Data {
        if let body = request.httpBody { return body }
        guard let stream = request.httpBodyStream else { return Data() }
        stream.open()
        defer { stream.close() }
        var out = Data()
        var buffer = [UInt8](repeating: 0, count: 256 * 1024)
        while true {
            let count = stream.read(&buffer, maxLength: buffer.count)
            if count <= 0 { break }
            out.append(buffer, count: count)
        }
        return out
    }

    private func reply(_ task: WKURLSchemeTask, _ status: Int, _ headers: [String: String], _ body: Data) {
        guard alive(task), let url = task.request.url else { return }
        var fields = headers
        fields["Content-Length"] = String(body.count)
        task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: fields)!)
        if !body.isEmpty { task.didReceive(body) }
        task.didFinish()
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        // URL.path drops a trailing slash and decodes escapes, which turned /pass/ (the client's own "/") into a missing
        // file in the first run. The path as sent keeps both.
        let components = URLComponents(url: url, resolvingAgainstBaseURL: false)
        let path = components?.percentEncodedPath ?? url.path
        let query = components?.queryItems ?? []
        let number = { (name: String, fallback: Int) in Int(query.first { $0.name == name }?.value ?? "") ?? fallback }
        switch path {
        case "/link/down":
            link.openDown(task)
        case "/link/up":
            let body = Self.body(of: task.request)
            let kind = task.request.httpBody != nil ? "httpBody" : task.request.httpBodyStream != nil ? "stream" : "none"
            link.up(body)
            reply(task, 200, ["X-Got": String(body.count), "X-Body-Kind": kind], Data())
        case "/bench/ping":
            reply(task, 200, ["Content-Type": "text/plain"], Data("pong".utf8))
        case "/bench/up":
            let body = Self.body(of: task.request)
            benchUpBytes += body.count
            let kind = task.request.httpBody != nil ? "httpBody" : task.request.httpBodyStream != nil ? "stream" : "none"
            reply(task, 200, ["X-Got": String(body.count), "X-Body-Kind": kind], Data())
        case "/bench/down":
            let size = number("size", 1 << 20)
            let piece = max(1024, number("piece", 1 << 20))
            task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
                "Content-Type": "application/octet-stream", "Content-Length": String(size),
            ])!)
            var sent = 0
            while sent < size, alive(task) {
                let count = min(piece, size - sent)
                var part = Data(capacity: count)
                while part.count < count { part.append(Self.patternMiB.prefix(count - part.count)) }
                task.didReceive(part)
                sent += count
            }
            if alive(task) { task.didFinish() }
        default:
            if path.hasPrefix("/pass/") {
                pass.start(task, path: String(path.dropFirst("/pass".count)), query: components?.percentEncodedQuery)
            } else {
                file(task, path)
            }
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        stopped[ObjectIdentifier(task as AnyObject)] = task
        link.stopped(task)
        pass.stop(task)
    }

    private func file(_ task: WKURLSchemeTask, _ path: String) {
        let name = path == "/" ? "core.html" : String(path.dropFirst())
        guard !name.contains(".."), let folder = Bundle.main.url(forResource: "relay-spike", withExtension: nil),
              let data = try? Data(contentsOf: folder.appendingPathComponent(name))
        else {
            note("coreFileMissing", ["path": path])
            return reply(task, 404, ["Content-Type": "text/plain"], Data("no such file".utf8))
        }
        let type: String
        switch (name as NSString).pathExtension {
        case "html": type = "text/html; charset=utf-8"
        case "mjs", "js": type = "text/javascript; charset=utf-8"
        default: type = "application/octet-stream"
        }
        reply(task, 200, ["Content-Type": type, "Cache-Control": "no-store"], data)
    }
}

/// Passes the core page's requests on to the Engine on the runner (backend=engine), with URLSession: a hop the real
/// core will not have. The page asks for marinara-core://app/pass/<path> with the request's headers in X-Pass
/// (base64 JSON) and gets the Engine's status and headers in X-Pass-Status and X-Pass-Headers, so that fetch hides
/// none of them.
final class SpikePassThrough: NSObject, URLSessionDataDelegate {
    private let engine: String
    private var byTask: [Int: WKURLSchemeTask] = [:]
    private var byScheme: [ObjectIdentifier: URLSessionTask] = [:]
    private(set) var started = 0
    private lazy var session: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieAcceptPolicy = .never
        configuration.httpShouldSetCookies = false
        configuration.urlCache = nil
        configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
        configuration.timeoutIntervalForRequest = 600
        configuration.httpMaximumConnectionsPerHost = 16
        return URLSession(configuration: configuration, delegate: self, delegateQueue: .main)
    }()

    init(engine: String) {
        self.engine = engine
    }

    func start(_ task: WKURLSchemeTask, path: String, query: String?) {
        guard let url = URL(string: engine + path + (query.map { "?" + $0 } ?? "")) else {
            return task.didFailWithError(URLError(.badURL))
        }
        var request = URLRequest(url: url)
        request.httpMethod = task.request.httpMethod ?? "GET"
        if let packed = task.request.value(forHTTPHeaderField: "X-Pass"), let data = Data(base64Encoded: packed),
           let pairs = (try? JSONSerialization.jsonObject(with: data)) as? [[String]] {
            for pair in pairs where pair.count == 2 { request.addValue(pair[1], forHTTPHeaderField: pair[0]) }
        }
        let body = CoreScheme.body(of: task.request)
        if !body.isEmpty { request.httpBody = body }
        let sessionTask = session.dataTask(with: request)
        byTask[sessionTask.taskIdentifier] = task
        byScheme[ObjectIdentifier(task as AnyObject)] = sessionTask
        started += 1
        sessionTask.resume()
    }

    func stop(_ task: WKURLSchemeTask) {
        guard let sessionTask = byScheme.removeValue(forKey: ObjectIdentifier(task as AnyObject)) else { return }
        byTask[sessionTask.taskIdentifier] = nil
        sessionTask.cancel()
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                    completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        guard let task = byTask[dataTask.taskIdentifier], let url = task.request.url,
              let http = response as? HTTPURLResponse
        else { return completionHandler(.cancel) }
        // URLSession decodes compressed bodies, so their encoding and length no longer hold.
        let dropped: Set<String> = ["content-encoding", "content-length", "transfer-encoding", "connection"]
        let pairs = http.allHeaderFields.compactMap { key, value -> [String]? in
            guard let name = key as? String, !dropped.contains(name.lowercased()) else { return nil }
            return [name, "\(value)"]
        }
        let packed = SpikeFrame.json(pairs).base64EncodedString()
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": "application/octet-stream", "X-Pass-Status": String(http.statusCode), "X-Pass-Headers": packed,
        ])!)
        completionHandler(.allow)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        byTask[dataTask.taskIdentifier]?.didReceive(data)
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let scheme = byTask.removeValue(forKey: task.taskIdentifier) else { return }
        byScheme[ObjectIdentifier(scheme as AnyObject)] = nil
        if let error { scheme.didFailWithError(error) } else { scheme.didFinish() }
    }
}

/// The byte-channel bench's script messages with a reply (WKScriptMessageHandlerWithReply), and the link's way up
/// when a POST to the scheme does not carry its body.
final class SpikeMessages: NSObject, WKScriptMessageHandlerWithReply {
    weak var link: CoreLink?
    private(set) var upBytes = 0

    init(link: CoreLink) {
        self.link = link
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        if message.name == "spikeLink" {
            if let text = message.body as? String, let data = Data(base64Encoded: text) {
                link?.up(data)
                return replyHandler(data.count, nil)
            }
            return replyHandler(nil, "not base64")
        }
        guard let body = message.body as? [String: Any], let op = body["op"] as? String else {
            return replyHandler(["type": String(describing: type(of: message.body)),
                                 "value": String(String(describing: message.body).prefix(120))], nil)
        }
        switch op {
        case "ping":
            replyHandler("pong", nil)
        case "up":
            let data = Data(base64Encoded: body["data"] as? String ?? "") ?? Data()
            upBytes += data.count
            replyHandler(data.count, nil)
        case "down":
            let size = body["size"] as? Int ?? 0
            var out = Data(capacity: size)
            while out.count < size { out.append(CoreScheme.patternMiB.prefix(size - out.count)) }
            replyHandler(out.base64EncodedString(), nil)
        case "probe":
            let value = body["value"]
            replyHandler(["type": value.map { String(describing: type(of: $0)) } ?? "nil",
                          "value": String(String(describing: value ?? "nil").prefix(160)),
                          "bytes": (value as? Data)?.count ?? -1], nil)
        default:
            replyHandler(nil, "unknown op")
        }
    }
}
#endif
