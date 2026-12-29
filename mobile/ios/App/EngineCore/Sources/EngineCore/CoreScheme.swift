import Foundation
import WebKit

/// A part of the app that answers the core's page: its files, its HTTP, its secrets and the relay. CorePage is made
/// with the plugins it has. Each answers every address under its own name, marinara-core://app/<name>/<call>?<fields>,
/// and only for the main frame of the core's page: CoreScheme checks that before a plugin hears of a request.
public protocol CorePlugin: AnyObject {
    var name: String { get }
    /// Called on the main thread, which also draws the interface: a plugin does its work on a queue of its own and
    /// answers through `reply`.
    func answer(_ request: CoreRequest, _ reply: CoreReply)
    /// When it last had something in hand that breaks off if iOS stops the app; .distantFuture while it has. Main thread.
    var workedAt: Date { get }
    /// Whether the core's worker calls it, not the page, with a key that opens no other plugin.
    var answersWorker: Bool { get }
    /// The page is about to load, and nothing of the core runs. On the main thread, which waits for it.
    func pageLoads(note: (String) -> Void)
}

extension CorePlugin {
    /// A part whose calls are over in no time.
    public var workedAt: Date { .distantPast }
    public var answersWorker: Bool { false }
    public func pageLoads(note: (String) -> Void) {}
}

/// One call of the core's page.
public struct CoreRequest {
    /// The path after the plugin's name: "write" of /files/write.
    public let call: String
    /// The request as WebKit gives it: the method, the headers and the page's whole body.
    public let request: URLRequest
    private let fields: [Substring: Substring]

    init(call: String, request: URLRequest, query: String?) {
        self.call = call
        self.request = request
        let pairs = (query ?? "").split(separator: "&").map { $0.split(separator: "=", maxSplits: 1, omittingEmptySubsequences: false) }
        fields = Dictionary(pairs.map { ($0[0], $0.count > 1 ? $0[1] : "") }, uniquingKeysWith: { first, _ in first })
    }

    /// The bytes the page sent, never encoded. WebKit holds them once for the app, and they go when this request does.
    public var body: Data { request.httpBody ?? Data() }

    /// A field of the address, as the page wrote it before encodeURIComponent; nil when it is missing or is not UTF-8,
    /// which half of a UTF-16 pair never is.
    public func text(_ name: String) -> String? {
        guard let value = fields[Substring(name)] else { return nil }
        var bytes: [UInt8] = []
        var rest = Substring(value).utf8
        while let byte = rest.popFirst() {
            guard byte == UInt8(ascii: "%") else {
                bytes.append(byte)
                continue
            }
            let pair = String(decoding: rest.prefix(2), as: UTF8.self)
            guard pair.utf8.count == 2, let decoded = UInt8(pair, radix: 16) else { return nil }
            bytes.append(decoded)
            rest = rest.dropFirst(2)
        }
        return String(bytes: bytes, encoding: .utf8)
    }

    /// A field that is a whole number from 0 to 2^53 - 1, the largest a JavaScript number holds exactly; else nil.
    public func whole(_ name: String) -> Int64? {
        guard let value = fields[Substring(name)], !value.isEmpty, value.utf8.allSatisfy({ (48...57).contains($0) }),
              let number = Int64(value), number < 1 << 53
        else { return nil }
        return number
    }
}

/// The answer to one request, whole (send) or streamed (head, piece again and again, end). Call it from any thread: the
/// steps reach the page in the order they were called. After the page has stopped the request they do nothing.
///
/// WebKit takes every piece at once and holds what the page has not read yet, so a plugin that streams more than the
/// page should hold must wait for the page to ask.
public final class CoreReply: @unchecked Sendable {
    /// What to do when the page stops the request before its end: it aborted it, it was reloaded, or its process ended.
    /// Set it in the plugin's answer(); called on the main thread, once.
    public var onStop: (() -> Void)?

    // Both on the main thread only.
    private var task: (any WKURLSchemeTask)?
    private let closed: () -> Void
    private let defaults: [String: String]

    /// `defaults` are headers of every answer that sets no other value for them.
    init(
        _ task: any WKURLSchemeTask, defaults: [String: String] = ["Cache-Control": "no-store"],
        closed: @escaping () -> Void
    ) {
        self.task = task
        self.defaults = defaults
        self.closed = closed
    }

    public func send(_ status: Int, _ headers: [String: String] = [:], _ body: Data = Data()) {
        head(status, headers.merging(["Content-Length": String(body.count)]) { given, _ in given })
        if !body.isEmpty { piece(body) }
        end()
    }

    public func head(_ status: Int, _ headers: [String: String] = [:]) {
        step { [self] task in
            guard let url = task.request.url,
                  let response = HTTPURLResponse(
                      url: url, statusCode: status, httpVersion: "HTTP/1.1",
                      headerFields: headers.merging(defaults) { given, _ in given })
            else {
                finished()
                return task.didFailWithError(URLError(.badServerResponse))
            }
            task.didReceive(response)
        }
    }

    public func piece(_ data: Data) {
        step { $0.didReceive(data) }
    }

    public func end() {
        step { [self] in
            finished()
            $0.didFinish()
        }
    }

    /// Breaks the answer off: the page's fetch, or its read of the body, fails.
    public func fail(_ error: Error) {
        step { [self] in
            finished()
            $0.didFailWithError(error)
        }
    }

    /// WebKit stopped the task, which takes no call from then on.
    func stopped() {
        task = nil
        let onStop = onStop
        self.onStop = nil
        onStop?()
    }

    private func finished() {
        task = nil
        onStop = nil
        closed()
    }

    private func step(_ work: @escaping (any WKURLSchemeTask) -> Void) {
        DispatchQueue.main.async { [self] in
            if let task { work(task) }
        }
    }
}

/// Answers marinara-core://app in the core's web view: the page's own files from a folder, and the plugins' calls. No
/// other web view of the app has a handler for the scheme, and the app claims it nowhere, so neither the interface nor
/// another app can make a request here.
///
/// Inside the web view, a call reaches a plugin only with the key of the page's load. CorePage makes a new one for each
/// load and hands it to that page's main frame alone, whose first script takes it (mobile/core/ios-app.mjs). WebKit does
/// not tell a handler which frame a request came from, and a request that a frame of another origin sends without CORS
/// names no origin, so the key is what tells the core's page from anything else inside it. The core's worker has another,
/// for the one plugin that it calls itself (SecretsPlugin).
final class CoreScheme: NSObject, WKURLSchemeHandler {
    static let name = "marinara-core"
    static let host = "app"
    static let keyHeader = "X-Marinara-Key"

    /// The key of the page's current load, and its worker's; nil before the first.
    var key: String?
    var workerKey: String?

    private let folder: URL
    /// index.html's content security policy, sent with each of the page's files: a worker takes the policy its own
    /// script comes with, not the page's, and core-worker.mjs starts no core without it. Nil when the page sets none.
    private let policy: String?
    private let plugins: [String: CorePlugin]
    private let note: (String) -> Void
    private var replies: [ObjectIdentifier: CoreReply] = [:]
    /// Reads the page's files, off the main thread.
    private let reader = DispatchQueue(label: "net.marinaraengine.app.core-page", qos: .userInitiated)

    init(folder: URL, plugins: [CorePlugin], note: @escaping (String) -> Void) {
        self.folder = folder
        let page = try? String(contentsOf: folder.appendingPathComponent("index.html"), encoding: .utf8)
        policy = page?.firstMatch(of: #/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/#).map { String($0.1) }
        self.plugins = Dictionary(uniqueKeysWithValues: plugins.map { ($0.name, $0) })
        self.note = note
    }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        let id = ObjectIdentifier(task)
        // Kept until the task ends, so no other task can take its identity meanwhile.
        let reply = CoreReply(task) { [weak self] in self?.replies[id] = nil }
        replies[id] = reply
        guard let url = task.request.url, url.host == Self.host,
              let address = URLComponents(url: url, resolvingAgainstBaseURL: false)
        else { return reply.send(404) }
        let names = address.percentEncodedPath.split(separator: "/", omittingEmptySubsequences: true).map(String.init)
        guard let first = names.first, let plugin = plugins[first] else { return sendFile(names, reply) }
        guard let key = plugin.answersWorker ? workerKey : key, task.request.value(forHTTPHeaderField: Self.keyHeader) == key else {
            note("Refused a call from outside the core page's main frame")
            return reply.send(403)
        }
        let call = names.dropFirst().joined(separator: "/")
        plugin.answer(CoreRequest(call: call, request: task.request, query: address.percentEncodedQuery), reply)
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {
        replies.removeValue(forKey: ObjectIdentifier(task))?.stopped()
    }

    /// One of the page's own files, which are part of the app and hold nothing of the person's.
    private func sendFile(_ encoded: [String], _ reply: CoreReply) {
        let names = encoded.compactMap(\.removingPercentEncoding)
        guard !names.isEmpty, names.count == encoded.count,
              !names.contains(where: { $0 == "." || $0 == ".." || $0.contains("/") || $0.contains("\0") })
        else { return reply.send(404) }
        let file = names.reduce(folder) { $0.appendingPathComponent($1, isDirectory: false) }
        var headers = ["Content-Type": Self.types[file.pathExtension] ?? "application/octet-stream"]
        headers["Content-Security-Policy"] = policy
        reader.async { [headers] in
            guard let data = try? Data(contentsOf: file) else { return reply.send(404) }
            reply.send(200, headers, data)
        }
    }

    private static let types = [
        "css": "text/css; charset=utf-8", "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8",
        "json": "application/json", "mjs": "text/javascript; charset=utf-8", "wasm": "application/wasm",
    ]
}
