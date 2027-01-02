import Foundation
import Security

/// The app's HTTP for the core's page. mobile/core/ios-http.mjs is its page half.
///
/// A call is a POST to marinara-core://app/http/<call>, its fields in the address, each through encodeURIComponent:
///
///   resolve?name=              200 with [{"address", "family"}], none for a name without addresses
///   request?id=&url=&method=&headers=[["name", "value"], ...]&connectTo=&length=
///                              200 once the headers are in, with {"status", "statusText", "headers",
///                              "reachedAddress", "body"} through encodeURIComponent in the header X-Marinara-Answer.
///                              The request's body is the call's, `length` says how many bytes it has, and both are
///                              left out when there is none; so is connectTo.
///   read?id=                   200 with the next piece of the reply's body, 204 at its end
///
/// A call that failed answers 400 with {"code", "message"}, the code left out when the contract has none. `id` is any
/// text the page used for no other request.
///
/// The answer to `request` stays open, with no body, until the reply has been read to its end. Stopping that one call at
/// any time, as the page does when the core gives up, and as WebKit does for a page that is reloaded or whose process
/// ended, stops the exchange and closes its connection.
///
/// The reply does not come as the body of that open answer, as Android's does, because WebKit does not hand a page all
/// of a long answer: of 14.5 MB sent to a page that asked for more as it read, 0.7 MB stayed in WebKit and the page
/// waited for it without end. A call for each piece costs about a quarter of a millisecond on a Mac.
public final class HostHttpPlugin: CorePlugin {
    /// The app's own, which trusts the system's authorities and no other.
    public static let app = HostHttpPlugin()

    public let name = "http"
    private let queue = DispatchQueue(label: "net.marinaraengine.app.http", qos: .userInitiated, autoreleaseFrequency: .workItem)
    private let http: HostHttp
    /// The requests under way and the call that keeps each, by id. On `queue`.
    private var exchanges: [String: (exchange: HostHttpExchange, call: CoreReply)] = [:]
    /// When the page last got a reply, or a piece of one. On `queue`.
    private var answeredAt = Date.distantPast

    /// `anchors`: authorities the check trusts besides the system's.
    public init(anchors: [SecCertificate] = []) {
        http = HostHttp(anchors: anchors, queue: queue)
    }

    /// A request the core waits for is work: a model's reply, a picture, a download. One whose reply the core left unread
    /// is open too, and may stay so.
    public var workedAt: Date {
        queue.sync { exchanges.values.contains { !$0.exchange.hasBodyToRead } ? .distantFuture : answeredAt }
    }

    public func answer(_ request: CoreRequest, _ reply: CoreReply) {
        switch request.call {
        case "resolve":
            http.resolve(request.text("name") ?? "") { result in
                switch result {
                case let .success(addresses):
                    Self.send(reply, addresses.map { Address(address: $0.text, family: $0.isIPv6 ? 6 : 4) })
                case let .failure(failure):
                    Self.refuse(reply, failure)
                }
            }
        case "request":
            let id = request.text("id") ?? ""
            reply.onStop = { [weak self] in
                self?.queue.async { self?.stop(id, reply) }
            }
            queue.async { [self] in
                do {
                    try start(request, reply)
                } catch {
                    Self.refuse(reply, error as? HostHttpFailure ?? HostHttpFailure(nil, "\(error)"))
                }
            }
        case "read":
            queue.async { [self] in read(request.text("id") ?? "", reply) }
        default:
            Self.refuse(reply, HostHttpFailure(nil, "No call named \(request.call)"))
        }
    }

    private struct Address: Encodable {
        let address: String
        let family: Int
    }

    private func start(_ call: CoreRequest, _ reply: CoreReply) throws {
        guard let id = call.text("id"), !id.isEmpty, exchanges[id] == nil else {
            throw HostHttpFailure(nil, "The request has no id of its own")
        }
        guard let url = call.text("url"), let method = call.text("method"),
              let headers = call.text("headers").flatMap({ try? JSONDecoder().decode([[String]].self, from: Data($0.utf8)) })
        else { throw HostHttpFailure(nil, "The request has no url, method or headers") }
        let connectTo = try call.text("connectTo").map { text in
            guard let address = IPAddress(text) else { throw HostHttpFailure(nil, "connectTo is not an IP address") }
            return address
        }
        // WebKit hands the app no bytes for some kinds of body.
        let length = call.whole("length")
        guard Int64(call.body.count) == length ?? 0 else {
            throw HostHttpFailure(nil, "The request did not bring all of its body")
        }
        let request = try HostHttpRequest(url: url, method: method, headers: headers, body: length == nil ? nil : call.body)
        let exchange = http.exchange(request, connectTo: connectTo)
        exchanges[id] = (exchange, reply)
        exchange.start { [weak self] result in
            self?.answeredAt = Date()
            switch result {
            case let .success(head):
                let json = String(decoding: Self.json(head), as: UTF8.self)
                reply.head(200, ["X-Marinara-Answer": json.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""])
                if !head.body { self?.end(id) }
            case let .failure(failure):
                self?.exchanges[id] = nil
                Self.refuse(reply, failure)
            }
        }
    }

    private func read(_ id: String, _ reply: CoreReply) {
        guard let exchange = exchanges[id]?.exchange, exchange.hasBodyToRead else {
            return Self.refuse(reply, HostHttpFailure(nil, "There is no such request, or it is being read"))
        }
        exchange.read { [weak self] result in
            self?.answeredAt = Date()
            switch result {
            case let .success(piece?):
                reply.send(200, ["Content-Type": "application/octet-stream"], piece)
            case .success(nil):
                reply.send(204)
                self?.end(id)
            case let .failure(failure):
                Self.refuse(reply, failure)
                self?.end(id)
            }
        }
    }

    private func end(_ id: String) {
        exchanges.removeValue(forKey: id)?.call.end()
    }

    private func stop(_ id: String, _ call: CoreReply) {
        guard exchanges[id]?.call === call else { return }
        exchanges.removeValue(forKey: id)?.exchange.cancel()
    }

    /// Text, numbers and lists of them, which JSON always holds.
    private static func json(_ value: some Encodable) -> Data {
        (try? JSONEncoder().encode(value)) ?? Data()
    }

    private static func send(_ reply: CoreReply, _ value: some Encodable) {
        reply.send(200, ["Content-Type": "application/json"], json(value))
    }

    private static func refuse(_ reply: CoreReply, _ failure: HostHttpFailure) {
        reply.send(400, ["Content-Type": "application/json"], json(["code": failure.code, "message": failure.message].compactMapValues { $0 }))
    }
}
