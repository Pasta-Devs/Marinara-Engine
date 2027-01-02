import Foundation

/// Where an answer of the core goes: a page's request (PageAnswer) or a file to save (FileAnswer). Called on the main
/// thread, in order: head, piece again and again, end; or fail, once, instead of what would come next.
protocol AnswerSink: AnyObject {
    func head(_ head: AnswerHead)
    /// `taken` lets the core send another piece; call it once, when this one is written or handed on.
    func piece(_ bytes: Data, taken: @escaping () -> Void)
    func end()
    /// Before the head this is a 502 with the message; after it the answer breaks off, as a dropped connection does.
    func fail(_ why: String)
}

/// An answer's status line and headers, as the core sent them: a repeated name as separate pairs, Set-Cookie included.
struct AnswerHead {
    let status: Int
    let headers: [(name: String, value: String)]

    func value(_ name: String) -> String? {
        headers.first { $0.name.lowercased() == name }?.value
    }
}

/// The body of a request to the core, from whoever sends it: whole, or piece by piece as the interface's script sends
/// them (mobile/core/ios-interface.js). Main thread only.
final class RequestBody {
    /// Set by the exchange: more has come, or the end has.
    fileprivate var onMore: (() -> Void)?
    /// Set by the exchange: the sender gave up.
    fileprivate var onBreak: (() -> Void)?
    private var bytes = Data()
    private var taken: (() -> Void)?
    /// Told once that no more pieces are taken: whether the body is whole, or its exchange was over first.
    private var onOver: ((_ whole: Bool) -> Void)?
    private(set) var ended = false
    private(set) var broken = false

    init() {}

    init(whole: Data) {
        bytes = whole
        ended = true
    }

    /// The next piece of a body that comes in pieces. `taken` is called once the core has it all, and no other piece
    /// may be added before: that is what keeps a large upload in the interface's file and not in memory.
    func add(_ piece: Data, last: Bool, taken: @escaping () -> Void) {
        bytes = piece
        ended = last
        if piece.isEmpty { taken() } else { self.taken = taken }
        if last { over() }
        onMore?()
    }

    /// Calls back once the body is whole (true) or its exchange is over without it (false), which a sender that has no
    /// piece for now learns no other way.
    func whenOver(_ told: @escaping (_ whole: Bool) -> Void) {
        onOver = told
        if ended || broken { over() }
    }

    private func over() {
        onOver?(ended)
        onOver = nil
    }

    /// The sender will send no more, though the body has not ended.
    func breakOff() {
        guard !ended, !broken else { return }
        drop()
        onBreak?()
    }

    fileprivate var isEmpty: Bool { bytes.isEmpty }

    /// Whether its request is here, which reads it.
    var isRead: Bool { onMore != nil }

    /// Whether add() may be called.
    var takesMore: Bool { !ended && !broken && bytes.isEmpty }

    /// At most `limit` bytes of what has come, or nil when nothing waits.
    fileprivate func next(_ limit: Int) -> Data? {
        guard !bytes.isEmpty else { return nil }
        let piece = bytes.prefix(limit)
        bytes = bytes.dropFirst(limit)
        if bytes.isEmpty {
            bytes = Data()
            taken?()
            taken = nil
        }
        return piece
    }

    /// The exchange is over: what was not sent goes, and whoever waits to send more is told.
    fileprivate func drop() {
        broken = true
        bytes = Data()
        taken?()
        taken = nil
        over()
    }
}

/// The app's half of the protocol between a relay and the Engine core's page (#11270). The whole contract is the comment
/// at the top of mobile/core/relay-protocol.mjs; this class follows it and changes nothing in it. Android's half is
/// CoreRelay.java, and the two differ only in the link below and in what waits for a slow page.
///
/// The link. The page (mobile/core/ios-relay.mjs) carries the protocol's messages over two calls of its own scheme, each
/// an answer that ends, because an answer kept open now and then lost a request's last bytes (#11342) and may keep its
/// end back in WebKit (HostHttpPlugin.swift):
///
///   POST relay/send   messages of the page, joined; answered at once, and the page sends the next lot only then
///   POST relay/next   answered as soon as there is a message for the page, with all there are; one is always waiting
///
/// A message in either body is its length (4 bytes, little-endian, the highest bit set for bytes and clear for text) and
/// then itself. Both calls carry the key of the page's load, so nothing but the core's page reaches this class, and a
/// page that was loaded before the present one is refused (CoreScheme).
///
/// Saving. The core writes a change to the files 750 ms after it, unless asked sooner, so a change could die with the
/// page's process in that time. When the page has sent the whole answer to a request that can change something (any
/// method but GET, HEAD and OPTIONS), this class asks the page to flush, and the answer ends for the interface only once
/// that flush has: an answer the interface has whole is on disk. The head of an answer without a body waits as well,
/// because it is all of the answer the interface looks at. Flushes go one at a time, and the next one covers every answer
/// that ended meanwhile. When the flush fails or the page goes first, the exchange fails, as one in flight does. A
/// changing request that fails or is cancelled is flushed too, with nothing waiting for it.
///
/// A refused write. The page says what the storage refused once, at the first flush after it, and not whose write it was.
/// So whichever flush that is (one of the above, the app's or the page's own), every changing request open at that moment
/// fails at its end, also one whose own flush goes through; one that starts later does not. The cost: while the storage
/// refuses writes, a change that was written may be called not saved.
///
/// Memory. Of a request's body the core gets a piece of at most 1 MiB when it asks. Of an answer this class asks for
/// ANSWER_WINDOW pieces of at most 64 KiB and for more only as the sink takes them, so no more than 1 MiB of one answer
/// is on its way in the app. A file takes a piece once it is written. A page takes it at once: WebKit offers no way to
/// wait for a page that reads slowly, and keeps what it has not read in that page's process.
///
/// Main thread only.
final class CoreRelay: CorePlugin {
    let name = "relay"

    /// The protocol's version this class speaks (PROTOCOL_VERSION in relay-protocol.mjs).
    private static let version = 1
    /// Pieces of an answer asked for ahead of the sink, and how many it takes before this class asks for that many more.
    private static let answerWindow = 16
    private static let pullBatch = 4
    /// The most bytes of an answer, and of a request's body, in one piece (the protocol's).
    private static let answerPiece = 64 * 1024
    private static let bodyPiece = 1024 * 1024
    /// How long a request waits for a core page that says hello before it fails.
    private static let hold = 30.0

    /// The core's state as the page last said it: starting, ready or failed, with the reason.
    private(set) var state = "starting"
    private(set) var reason: String?
    /// The page said that the core is ready, or that it failed.
    var onState: (() -> Void)?
    /// The page, asked to close, says how far it is: it has begun, or its first save is written.
    var onClosing: ((_ saved: Bool) -> Void)?
    /// The page can no longer be reached though its process may live: its link broke.
    var onBroken: (() -> Void)?

    private var exchanges: [UInt32: Exchange] = [:]
    /// Flushes and stats asked of the page and not answered yet, by id: the page's answer, or nil when it went first.
    private var asked: [UInt32: ([String: Any]?) -> Void] = [:]
    private var lastId: UInt32 = 0
    /// Whether a page said hello and is still there, and why it cannot be worked with: its version differs.
    private var open = false
    private var mismatch: String?
    /// Whether a flush this class asked after a change is in flight, and whether another change ended since.
    private var flushing = false
    private var changedSince = false
    /// Changing exchanges whose answer has ended and that wait for the next flush to end for the interface.
    private var unsaved: [Exchange] = []
    /// When a request that can change something last ended.
    private var changedAt = Date.distantPast

    /// The page's relay/next, while it waits, and the messages it has not been given.
    private var next: CoreReply?
    private var outbox: [Data] = []
    private var delivering = false

    // For the checks: what is held on its way to a sink or to the page, now and at most, when the core was ready, and how
    // long each request took and whether it was the interface's own.
    private(set) var held = 0
    private(set) var peakHeld = 0
    private(set) var readyAt: Date?
    var onTimed: ((_ request: String, _ own: Bool, _ waited: TimeInterval, _ headed: TimeInterval) -> Void)?

    // MARK: What the rest of the app calls

    /// A request of the interface's that can change something is work until its answer is written: a reply, an import, a
    /// save. One that only reads is not, because some of those stay open for as long as the interface does.
    var workedAt: Date { flushing || exchanges.values.contains { $0.changes } ? .distantFuture : changedAt }

    /// Sends a request to the core; the answer goes to `sink`. The request waits for a core page when there is none, up
    /// to 30 seconds. `path` is the path and query, such as /api/chats?limit=20. Send Content-Length when the body's
    /// length is known, so the page can refuse one larger than it takes before any of it travels.
    @discardableResult
    func request(
        _ method: String, _ path: String, headers: [(String, String)], body: RequestBody?, to sink: AnswerSink
    ) -> Exchange {
        let exchange = Exchange(nextId(), method, path, headers, body, sink, self)
        exchanges[exchange.id] = exchange
        send(exchange)
        return exchange
    }

    /// Asks the page to write every pending save, and says what the storage refused, or nil once all is written. With
    /// `closing` the core then closes, which also writes what it keeps for a moment on its own, and answers nothing more.
    func flush(closing: Bool = false, _ done: @escaping (String?) -> Void) {
        ask("flush", closing ? ["close": true] : [:]) { answer in
            done(answer == nil ? "The Engine's core page went away" : answer?["error"] as? String)
        }
    }

    /// What the page holds (open, heldBytes, peakHeldBytes) and what this class holds, at most since the last stats.
    func stats(_ done: @escaping ([String: Any]?) -> Void) {
        ask("stats") { [self] answer in
            done(answer?.merging(["relayOpen": exchanges.count, "relayHeldBytes": held, "relayPeakHeldBytes": peakHeld]) { $1 })
            peakHeld = held
        }
    }

    /// The core's page went away (its process ended, or it loads again): what was sent to it fails, and what comes from
    /// now on waits for the next page.
    func pageLeft(_ why: String) {
        open = false
        mismatch = nil
        outbox = []
        next = nil
        (state, reason) = ("starting", nil)
        for exchange in exchanges.values where exchange.sent { exchange.fail(why) }
        let waiting = asked.values
        asked = [:]
        waiting.forEach { $0(nil) }
    }

    /// No page will come again: every request fails, now and later.
    func close(_ why: String) {
        pageLeft(why)
        mismatch = why
        (state, reason) = ("failed", why)
        exchanges.values.forEach { $0.fail(why) }
    }

    // MARK: The link

    func answer(_ request: CoreRequest, _ reply: CoreReply) {
        switch request.call {
        case "send":
            reply.send(204)
            var rest = request.body
            while rest.count >= 4 {
                let word = rest.prefix(4).reversed().reduce(UInt32(0)) { $0 << 8 | UInt32($1) }
                let size = Int(word & 0x7fff_ffff)
                rest = rest.dropFirst(4)
                guard rest.count >= size else { return broken("The Engine's core page sent half a message") }
                take(rest.prefix(size), bytes: word >> 31 == 1)
                rest = rest.dropFirst(size)
            }
        case "next":
            next = reply
            // WebKit stops it when the page's process ends, which CorePage hears of too, and otherwise only when the
            // page has given its link up.
            reply.onStop = { [weak self] in
                guard let self, next === reply else { return }
                next = nil
                onBroken?()
            }
            deliver()
        default:
            reply.send(404)
        }
    }

    private func broken(_ why: String) {
        pageLeft(why)
        onBroken?()
    }

    private func post(_ message: [String: Any]) {
        guard let text = try? JSONSerialization.data(withJSONObject: message) else { return }
        post(text, high: 0)
    }

    private func post(_ message: Data, high: UInt32) {
        var frame = Data(capacity: 4 + message.count)
        withUnsafeBytes(of: (UInt32(message.count) | high << 31).littleEndian) { frame.append(contentsOf: $0) }
        frame.append(message)
        outbox.append(frame)
        deliver()
    }

    /// Answers the waiting relay/next with every message there is: those of one turn of the main thread go together.
    private func deliver() {
        guard !delivering, next != nil, !outbox.isEmpty else { return }
        delivering = true
        DispatchQueue.main.async { [self] in
            delivering = false
            guard let reply = next, !outbox.isEmpty else { return }
            next = nil
            let messages = outbox
            outbox = []
            reply.send(200, [:], messages.count == 1 ? messages[0] : messages.reduce(into: Data(capacity: messages.reduce(0) { $0 + $1.count })) { $0.append($1) })
        }
    }

    // MARK: The protocol

    private func take(_ message: Data, bytes: Bool) {
        if bytes {
            guard open, mismatch == nil, message.count >= 4 else { return }
            let id = message.prefix(4).reversed().reduce(UInt32(0)) { $0 << 8 | UInt32($1) }
            if let exchange = exchanges[id], exchange.sent { exchange.piece(message.dropFirst(4)) }
            return
        }
        guard let data = (try? JSONSerialization.jsonObject(with: message)) as? [String: Any],
              let type = data["t"] as? String
        else { return }
        if type == "hello" { return hello(data["version"]) }
        guard open, mismatch == nil else { return }
        let id = (data["id"] as? NSNumber)?.uint32Value
        switch type {
        case "state":
            (state, reason) = (data["state"] as? String ?? "starting", data["reason"] as? String)
            if state == "ready" { readyAt = Date() }
            if state != "starting" { onState?() }
            return
        case "closing":
            onClosing?(data["saved"] as? Bool == true)
            return
        case "flushed", "stats":
            if type == "flushed", let error = data["error"] as? String {
                // Whoever asked for the flush, it is for every change in flight: the page does not say whose write it was.
                for exchange in exchanges.values where exchange.changes { exchange.refused = exchange.refused ?? error }
            }
            // A flush the page made on its own (hidden, unloaded) has no id.
            if let id { asked.removeValue(forKey: id)?(data) }
            return
        default:
            break
        }
        guard let id, let exchange = exchanges[id], exchange.sent else { return }
        switch type {
        case "pull": exchange.bodyPull((data["n"] as? NSNumber)?.intValue ?? 0)
        case "head": exchange.head(data)
        case "end": exchange.end()
        case "error": exchange.fail(data["message"] as? String ?? "The Engine's core failed")
        default: break
        }
    }

    private func hello(_ version: Any?) {
        // A page says hello once, when it loads: whatever was sent to a page before it is gone with that page.
        if open { pageLeft("The Engine's core page loaded again") }
        open = true
        post(["t": "hello", "version": Self.version])
        guard (version as? NSNumber)?.intValue == Self.version else {
            let why = "The Engine's core page speaks version \(version ?? "none") of the relay protocol and the app speaks "
                + "\(Self.version): the app and its core page come from different builds"
            mismatch = why
            (state, reason) = ("failed", why)
            exchanges.values.forEach { $0.fail(why) }
            onState?()
            return
        }
        // Requests that waited for a page go to this one, in the order they came.
        exchanges.values.sorted { $0.order < $1.order }.forEach(send)
    }

    /// Sends a request to the page, or keeps it until a page says hello.
    private func send(_ exchange: Exchange) {
        guard !exchange.done, !exchange.sent else { return }
        if let mismatch { return exchange.fail(mismatch) }
        guard open else {
            guard !exchange.waits else { return }
            exchange.waits = true
            DispatchQueue.main.asyncAfter(deadline: .now() + Self.hold) { [weak exchange] in
                if let exchange, !exchange.sent { exchange.fail("No Engine core page answered") }
            }
            return
        }
        exchange.sent = true
        exchange.sentAt = Date().timeIntervalSince1970
        post([
            "t": "request", "id": Int(exchange.id), "method": exchange.method, "path": exchange.path,
            "headers": exchange.headers.map { [$0.0, $0.1.trimmingCharacters(in: CharacterSet(charactersIn: " \t"))] },
            "body": exchange.body != nil,
        ])
    }

    private func ask(_ type: String, _ more: [String: Any] = [:], _ done: @escaping ([String: Any]?) -> Void) {
        guard open, mismatch == nil else { return done(nil) }
        let id = nextId()
        asked[id] = done
        post(["t": type, "id": Int(id)].merging(more) { $1 })
    }

    /// An id from 1 to 2^32 - 1 that nothing in flight has.
    private func nextId() -> UInt32 {
        repeat { lastId = lastId == .max ? 1 : lastId + 1 } while exchanges[lastId] != nil || asked[lastId] != nil
        return lastId
    }

    /// A request that can change something has ended: ask the page to write it now, one flush at a time. The exchanges
    /// waiting in `unsaved` end for the interface once the flush that covers them has.
    private func changed() {
        guard !flushing else {
            changedSince = true
            return
        }
        flushing = true
        changedSince = false
        let covered = unsaved
        unsaved = []
        flush { [self] error in
            flushing = false
            for exchange in covered {
                if let error = error ?? exchange.refused { exchange.fail("The Engine's core could not write the change: \(error)") } else { exchange.finish() }
            }
            if changedSince || !unsaved.isEmpty { changed() }
        }
    }

    private func hold(_ bytes: Int) {
        held += bytes
        peakHeld = max(peakHeld, held)
    }

    /// One request, from its message to the end of its answer. Main thread only.
    final class Exchange {
        fileprivate let id: UInt32
        fileprivate let order: UInt64
        fileprivate let method: String
        fileprivate let path: String
        fileprivate let headers: [(String, String)]
        fileprivate let body: RequestBody?
        fileprivate var sent = false
        fileprivate var waits = false
        fileprivate var sentAt = 0.0
        fileprivate private(set) var done = false
        /// What the storage refused, as any flush heard while this change was in flight. The core does not make a refused
        /// file change again, so the exchange fails with it, also when its own flush goes through.
        fileprivate var refused: String?

        private static var made: UInt64 = 0
        private let madeAt = Date().timeIntervalSince1970
        private let sink: AnswerSink
        private unowned let relay: CoreRelay
        /// Whether the request can change something, and whether a flush after it was asked for.
        fileprivate let changes: Bool
        private var settled = false
        private var headed = false
        private var ended = false
        /// The head of an answer without a body, until the answer ends.
        private var held: AnswerHead?
        /// Pieces of the body the page asked for and has not got; pieces of the answer it was asked for and has not
        /// sent; and pieces the sink took since the last pull.
        private var bodyCredits = 0
        private var owed = 0
        private var taken = 0

        fileprivate init(
            _ id: UInt32, _ method: String, _ path: String, _ headers: [(String, String)], _ body: RequestBody?,
            _ sink: AnswerSink, _ relay: CoreRelay
        ) {
            Self.made += 1
            order = Self.made
            (self.id, self.method, self.path, self.headers, self.body) = (id, method, path, headers, body)
            (self.sink, self.relay) = (sink, relay)
            changes = !["GET", "HEAD", "OPTIONS"].contains(method)
            body?.onMore = { [weak self] in self?.pump() }
            // The interface's upload broke off: the core sees its client go.
            body?.onBreak = { [weak self] in self?.leave("The upload broke off") }
        }

        /// The interface left: the core sees its client go, and the sink hears nothing more.
        func cancel() {
            leave(nil)
        }

        /// Ends the exchange on this side, with `why` for the sink if it is to hear it, and tells the page, which ends the
        /// core's request.
        private func leave(_ why: String?) {
            guard !done else { return }
            let tell = sent && !ended && relay.open
            close()
            if let why { sink.fail(why) }
            if tell { relay.post(["t": "cancel", "id": Int(id)]) }
        }

        fileprivate func head(_ data: [String: Any]) {
            guard !done, !headed else { return leave("The Engine's core page sent a second head for one request") }
            headed = true
            let now = Date().timeIntervalSince1970
            relay.onTimed?("\(method) \(path)", headers.contains { $0.0 == "Sec-Fetch-Site" }, sentAt - madeAt, now - sentAt)
            let pairs = (data["headers"] as? [[String]] ?? []).filter { $0.count == 2 }.map { (name: $0[0], value: $0[1]) }
            let head = AnswerHead(status: (data["status"] as? NSNumber)?.intValue ?? 502, headers: pairs)
            guard data["body"] as? Bool == true else {
                held = head
                return end()
            }
            sink.head(head)
            if !done { pull(CoreRelay.answerWindow) }
        }

        fileprivate func piece(_ bytes: Data) {
            guard !done else { return }
            guard headed, owed > 0, bytes.count <= CoreRelay.answerPiece else {
                return leave("The Engine's core page sent a piece of \(bytes.count) bytes the relay did not ask for")
            }
            owed -= 1
            relay.hold(bytes.count)
            sink.piece(bytes) { [weak self, relay] in
                relay.hold(-bytes.count)
                guard let self, !done, !ended else { return }
                taken += 1
                guard taken >= CoreRelay.pullBatch else { return }
                pull(taken)
                taken = 0
            }
        }

        /// The page sent the whole answer: it ends for the interface now, or, for a change, once the next flush has.
        fileprivate func end() {
            guard !done, headed, !ended else { return }
            ended = true
            guard changes, relay.open else { return finish() }
            settled = true
            relay.unsaved.append(self)
            relay.changed()
        }

        fileprivate func finish() {
            guard !done else { return }
            close()
            if let held { sink.head(held) }
            sink.end()
        }

        fileprivate func fail(_ why: String) {
            guard !done else { return }
            close()
            sink.fail(why)
        }

        private func close() {
            done = true
            relay.exchanges[id] = nil
            if changes { relay.changedAt = Date() }
            body?.drop()
            // A change that failed or was cancelled is written too, with nothing waiting for it.
            guard changes, sent, !settled, relay.open else { return }
            settled = true
            relay.changed()
        }

        private func pull(_ n: Int) {
            owed += n
            relay.post(["t": "pull", "id": Int(id), "n": n])
        }

        /// The page asked for n more pieces of the request's body.
        fileprivate func bodyPull(_ n: Int) {
            guard !done, body != nil, n > 0 else { return }
            bodyCredits += n
            pump()
        }

        private var bodyEnded = false

        private func pump() {
            guard !done, sent, !bodyEnded, let body else { return }
            while bodyCredits > 0, let piece = body.next(CoreRelay.bodyPiece) {
                bodyCredits -= 1
                var frame = Data(capacity: 4 + piece.count)
                withUnsafeBytes(of: id.littleEndian) { frame.append(contentsOf: $0) }
                frame.append(piece)
                relay.post(frame, high: 1)
            }
            guard body.ended, body.isEmpty else { return }
            bodyEnded = true
            relay.post(["t": "end", "id": Int(id)])
        }
    }
}
