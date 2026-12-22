#if DEBUG
import Foundation
import WebKit

// MEASUREMENT ONLY (#11270, not for merge): the relay spike's two ways to carry the interface's requests to the core
// page. A: a scheme handler on the interface's web view (marinara-ui://app). B: an HTTP/1.1 server on 127.0.0.1 with
// a secret made at each launch (an HttpOnly SameSite=Strict cookie) and an exact Host check. Debug builds only.

// MARK: A, the scheme handler

final class SpikeSchemeRelay: NSObject, WKURLSchemeHandler {
    static let scheme = "marinara-ui"
    static let host = "app"
    static var origin: String { "\(scheme)://\(host)" }
    let link: CoreLink
    var note: (String, [String: Any]) -> Void = { _, _ in }
    /// The relay's own cookies, which it adds to every request: WebKit keeps none for a custom scheme (measured).
    /// Kept in the app's defaults so that they outlive a restart (every cookie, session ones too: a measurement).
    var jarOn = true
    private(set) var jar: [(name: String, value: String, httpOnly: Bool)] = []
    private static let jarKey = "relaySpikeJar"
    private var running: [ObjectIdentifier: (id: UInt32, sink: SchemeSink)] = [:]
    /// Tasks WebKit stopped while the relay was still reading their body.
    private var stoppedEarly = Set<ObjectIdentifier>()
    private var reading = Set<ObjectIdentifier>()
    private(set) var started = 0
    /// The Content-Disposition each address last answered with: WebKit hands the navigation delegate a custom scheme's
    /// response without its headers (run 51079349847 showed an attachment drawn as a page), so the app keeps its own.
    var dispositions: [String: String] = [:]

    init(link: CoreLink) {
        self.link = link
        let saved = UserDefaults.standard.array(forKey: Self.jarKey) as? [[String: Any]] ?? []
        jar = saved.compactMap { entry in
            guard let name = entry["name"] as? String, let value = entry["value"] as? String else { return nil }
            return (name, value, entry["httpOnly"] as? Bool ?? false)
        }
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let request = task.request
        guard let url = request.url else { return task.didFailWithError(URLError(.badURL)) }
        started += 1
        guard url.host == Self.host else {
            // A request the relay does not answer: nothing else can carry a custom scheme, so it ends here.
            note("refusedHost", ["url": url.absoluteString])
            return task.didFailWithError(URLError(.cannotFindHost))
        }
        let bodyKind = request.httpBody != nil ? "httpBody" : request.httpBodyStream != nil ? "stream" : "none"
        if request.httpBody == nil, request.httpBodyStream != nil {
            // A body WebKit hands over as a stream (a Blob or a file): read it off the main thread first.
            let stream = request
            reading.insert(ObjectIdentifier(task as AnyObject))
            DispatchQueue.global(qos: .userInitiated).async {
                let data = CoreScheme.body(of: stream)
                DispatchQueue.main.async { self.begin(task, url: url, body: data, bodyKind: bodyKind) }
            }
            return
        }
        begin(task, url: url, body: request.httpBody, bodyKind: bodyKind)
    }

    private func begin(_ task: WKURLSchemeTask, url: URL, body: Data?, bodyKind: String) {
        let key = ObjectIdentifier(task as AnyObject)
        reading.remove(key)
        if stoppedEarly.remove(key) != nil { return }
        let request = task.request
        var headers = (request.allHTTPHeaderFields ?? [:]).map { ($0.key, $0.value) }
        let webKitCookie = headers.first { $0.0.lowercased() == "cookie" }?.1
        if jarOn, webKitCookie == nil, !jar.isEmpty {
            headers.append(("Cookie", jar.map { "\($0.name)=\($0.value)" }.joined(separator: "; ")))
        }
        var extra: [String: Any] = [
            "bodyKind": bodyKind, "cookieFrom": webKitCookie != nil ? "webkit" : (jarOn && !jar.isEmpty ? "relay" : "none"),
            "mainDocument": request.mainDocumentURL?.absoluteString ?? "",
        ]
        // WebKit's private view of the frame that asked (WKURLSchemeTaskPrivate._frame), to see whether a relay could
        // tell the main frame from a frame of another site.
        if let object = task as? NSObject, object.responds(to: NSSelectorFromString("_frame")),
           let frame = object.value(forKey: "_frame") as? NSObject,
           frame.responds(to: NSSelectorFromString("frameID")) {
            extra["frameID"] = "\(frame.value(forKey: "frameID") ?? "")"
        }
        let sink = SchemeSink(task: task, relay: self, method: request.httpMethod ?? "GET", body: body)
        let id = link.start(method: request.httpMethod ?? "GET", url: url.absoluteString, headers: headers, via: "A",
                            sink: sink, body: body.map { SpikeDataBody($0) }, extra: extra)
        running[key] = (id, sink)
        sink.onDone = { [weak self] in self?.running[key] = nil }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        let key = ObjectIdentifier(task as AnyObject)
        guard let entry = running.removeValue(forKey: key) else {
            if reading.contains(key) { stoppedEarly.insert(key) }
            return
        }
        entry.sink.stopped = true
        link.cancel(entry.id, why: "interface stopped the task")
    }

    /// Keeps the cookies of a reply's Set-Cookie headers (name, value and HttpOnly; nothing else is checked).
    func keep(_ setCookie: String) {
        let parts = setCookie.split(separator: ";").map { $0.trimmingCharacters(in: .whitespaces) }
        guard let pair = parts.first, let equals = pair.firstIndex(of: "=") else { return }
        let name = String(pair[..<equals])
        let value = String(pair[pair.index(after: equals)...])
        let httpOnly = parts.dropFirst().contains { $0.lowercased() == "httponly" }
        jar.removeAll { $0.name == name }
        if !parts.dropFirst().contains(where: { $0.lowercased() == "max-age=0" }) {
            jar.append((name, value, httpOnly))
        }
        UserDefaults.standard.set(jar.map { ["name": $0.name, "value": $0.value, "httpOnly": $0.httpOnly] },
                                  forKey: Self.jarKey)
    }

    /// A redirect through WebKit's private call (WKURLSchemeTaskPrivate), asked for with ?spi=1: WebKit checks the new
    /// address and the relay then answers it on the same task.
    func redirect(_ sink: SchemeSink, status: Int, headers: [String: String], location: String) -> Bool {
        let selector = NSSelectorFromString("_willPerformRedirection:newRequest:completionHandler:")
        guard let object = sink.task as? NSObject, object.responds(to: selector), let from = sink.url,
              let to = URL(string: location, relativeTo: from)?.absoluteURL,
              let response = HTTPURLResponse(url: from, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)
        else { return false }
        var next = URLRequest(url: to)
        let keepsBody = status == 307 || status == 308
        next.httpMethod = keepsBody ? sink.method : "GET"
        if keepsBody { next.httpBody = sink.body }
        typealias Call = @convention(c) (NSObject, Selector, URLResponse, NSURLRequest,
                                         @escaping @convention(block) (NSURLRequest?) -> Void) -> Void
        let call = unsafeBitCast(object.method(for: selector), to: Call.self)
        note("redirectSPI", ["status": status, "to": to.absoluteString])
        call(object, selector, response, next as NSURLRequest) { [weak self] request in
            guard let self, let request, !sink.stopped else {
                self?.note("redirectSPIRefused", ["to": to.absoluteString])
                sink.finish()
                return
            }
            let again = request as URLRequest
            let follow = SchemeSink(task: sink.task, relay: self, method: again.httpMethod ?? "GET", body: again.httpBody,
                                    url: again.url ?? to)
            follow.onDone = sink.onDone
            let key = ObjectIdentifier(sink.task as AnyObject)
            let id = self.link.start(method: again.httpMethod ?? "GET", url: again.url?.absoluteString ?? "",
                                     headers: (again.allHTTPHeaderFields ?? [:]).map { ($0.key, $0.value) }, via: "A",
                                     sink: follow, body: again.httpBody.map { SpikeDataBody($0) },
                                     extra: ["redirectedFrom": from.absoluteString])
            self.running[key] = (id, follow)
        }
        return true
    }
}

final class SchemeSink: SpikeSink {
    let task: WKURLSchemeTask
    weak var relay: SpikeSchemeRelay?
    let method: String
    let body: Data?
    /// The address the reply answers: the task's own, or where a redirect led.
    let url: URL?
    var stopped = false
    var onDone: (() -> Void)?
    private(set) var ended = false

    init(task: WKURLSchemeTask, relay: SpikeSchemeRelay, method: String, body: Data?, url: URL? = nil) {
        self.task = task
        self.relay = relay
        self.method = method
        self.body = body
        self.url = url ?? task.request.url
    }

    func finish() {
        guard !ended else { return }
        ended = true
        onDone?()
        onDone = nil
    }

    func head(status: Int, reason: String, headers: [(String, String)], hasBody: Bool) {
        guard !stopped, !ended, let url else { return }
        var fields: [String: String] = [:]
        for (name, value) in headers {
            if name.lowercased() == "set-cookie" { relay?.keep(value) }
            if name.lowercased() == "content-disposition" { relay?.dispositions[url.absoluteString] = value }
            // HTTPURLResponse holds one value per name, so a repeated header is joined with a comma.
            if let key = fields.keys.first(where: { $0.caseInsensitiveCompare(name) == .orderedSame }) {
                fields[key] = fields[key]! + ", " + value
            } else {
                fields[name] = value
            }
        }
        if (300..<400).contains(status), let location = fields.first(where: { $0.key.lowercased() == "location" })?.value,
           url.query?.contains("spi=1") ?? false, let relay, relay.redirect(self, status: status, headers: fields, location: location) {
            // The same task answers the new address; this sink takes nothing more.
            ended = true
            return
        }
        task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: fields)!)
        if !hasBody {
            task.didFinish()
            finish()
        }
    }

    func piece(_ data: Data, sent: @escaping () -> Void) {
        guard !stopped, !ended else { return }
        task.didReceive(data)
        sent()
    }

    func end() {
        guard !stopped, !ended else { return }
        task.didFinish()
        finish()
    }

    func fail(_ message: String) {
        guard !stopped, !ended else { return }
        task.didFailWithError(NSError(domain: NSURLErrorDomain, code: NSURLErrorNetworkConnectionLost,
                                      userInfo: [NSLocalizedDescriptionKey: message]))
        finish()
    }
}

// MARK: B, the loopback server

final class SpikeLoopback {
    let link: CoreLink
    var note: (String, [String: Any]) -> Void = { _, _ in }
    let secret: String
    static let cookieName = "marinara_relay"
    private(set) var listener: SpikeListener?
    private(set) var port: UInt16 = 0
    /// Ports that were taken when the app tried them.
    private(set) var taken: [[String: Any]] = []
    private(set) var refused = 0
    private(set) var answered = 0

    init(link: CoreLink) {
        self.link = link
        var bytes = [UInt8](repeating: 0, count: 24)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        secret = bytes.map { String(format: "%02x", $0) }.joined()
    }

    /// Listens on the first free port from `first`, trying `tries` ports.
    func start(first: UInt16, tries: Int, _ done: @escaping (UInt16?) -> Void) {
        func attempt(_ port: UInt16, _ left: Int) {
            let listener = SpikeListener(port: port) { [weak self] connection, head in self?.handle(connection, head) }
            listener.onState = { [weak self] state in self?.note("listener", ["port": Int(port), "state": state]) }
            listener.start(reuse: false) { [weak self] error in
                guard let self else { return }
                if let error {
                    self.taken.append(["port": Int(port), "error": "\(error)"])
                    self.note("portTaken", ["port": Int(port), "error": "\(error)"])
                    return left > 1 ? attempt(port + 1, left - 1) : done(nil)
                }
                self.listener = listener
                self.port = port
                done(port)
            }
        }
        attempt(first, tries)
    }

    func stop(closeConnections: Bool) {
        listener?.stop(closeConnections: closeConnections)
        listener = nil
        note("serverStopped", ["port": Int(port), "closedConnections": closeConnections])
    }

    /// Listens again on the same port, after iOS took the listener away.
    func restart(_ done: @escaping (Bool) -> Void) {
        let port = self.port
        listener?.stop(closeConnections: false)
        let listener = SpikeListener(port: port) { [weak self] connection, head in self?.handle(connection, head) }
        listener.onState = { [weak self] state in self?.note("listener", ["port": Int(port), "state": state]) }
        listener.start(reuse: true) { [weak self] error in
            self?.note("serverRestarted", ["port": Int(port), "error": error.map { "\($0)" } ?? ""])
            if error == nil { self?.listener = listener }
            done(error == nil)
        }
    }

    var listenerState: String { listener?.state ?? "none" }
    var openConnections: Int { listener?.openConnections ?? 0 }
    var connectionStates: [[String: Any]] { listener?.connectionStates ?? [] }

    private func handle(_ connection: SpikeConnection, _ head: SpikeHead) {
        let host = head.value("host") ?? ""
        let cookies = head.headers.filter { $0.0.lowercased() == "cookie" }.map(\.1).joined(separator: "; ")
        let pairs = cookies.split(separator: ";").map { $0.trimmingCharacters(in: .whitespaces) }
        let mine = "\(Self.cookieName)="
        let offered = pairs.filter { $0.hasPrefix(mine) }.map { String($0.dropFirst(mine.count)) }
        var why = ""
        if host != "127.0.0.1:\(port)" {
            why = "host"
        } else if offered.isEmpty {
            why = "no secret"
        } else if !offered.contains(secret) {
            why = "wrong secret"
        }
        if !why.isEmpty {
            refused += 1
            note("refused", ["why": why, "host": host, "path": String(head.target.prefix(120)),
                             "origin": head.value("origin") ?? "", "secFetchSite": head.value("sec-fetch-site") ?? ""])
            return connection.reply(status: 403, headers: [("Content-Type", "text/plain")], body: Data("refused: \(why)".utf8))
        }
        if head.value("upgrade")?.lowercased() == "websocket" {
            note("websocketUpgrade", ["path": head.target, "origin": head.value("origin") ?? ""])
            return connection.reply(status: 501, headers: [("Content-Type", "text/plain")], body: Data("no WebSocket".utf8))
        }
        answered += 1
        var headers = head.headers.filter { $0.0.lowercased() != "cookie" }
        let rest = pairs.filter { !$0.hasPrefix(mine) }
        if !rest.isEmpty { headers.append(("Cookie", rest.joined(separator: "; "))) }
        let sink = LoopbackSink(connection)
        let body: SpikeBody? = connection.hasBody ? ConnectionBody(connection) : nil
        let id = link.start(method: head.method, url: "http://127.0.0.1:\(port)\(head.target)", headers: headers, via: "B",
                            sink: sink, body: body, extra: ["connectionRequests": connection.requests])
        connection.onGone = { [weak self, weak sink] in
            sink?.gone = true
            self?.link.cancel(id, why: "the interface's connection closed")
        }
    }
}

final class ConnectionBody: SpikeBody {
    private let connection: SpikeConnection

    init(_ connection: SpikeConnection) {
        self.connection = connection
    }

    func next(_ deliver: @escaping (Data?, Error?) -> Void) {
        connection.readBody(max: 256 * 1024, deliver)
    }
}

final class LoopbackSink: SpikeSink {
    private let connection: SpikeConnection
    private var started = false
    var gone = false

    init(_ connection: SpikeConnection) {
        self.connection = connection
    }

    func head(status: Int, reason: String, headers: [(String, String)], hasBody: Bool) {
        guard !gone else { return }
        started = true
        connection.startReply(status: status, reason: reason, headers: headers)
        if !hasBody { connection.finishReply() }
    }

    func piece(_ data: Data, sent: @escaping () -> Void) {
        guard !gone else { return }
        connection.write(data, sent: sent)
    }

    func end() {
        guard !gone else { return }
        connection.finishReply()
    }

    func fail(_ message: String) {
        guard !gone else { return }
        if started {
            connection.abort()
        } else {
            connection.reply(status: 502, headers: [("Content-Type", "text/plain")], body: Data(message.utf8))
        }
    }
}
#endif
