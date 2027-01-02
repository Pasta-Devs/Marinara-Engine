import Foundation
import WebKit

/// Where files that the interface saves go: the app writes each to a file it is given here and says when it is whole.
/// SavedFiles in the app hands it to the system's save dialog.
@MainActor
public protocol InterfaceSaves: AnyObject {
    /// A new file for a save, by the name the Engine or the page gave it; nil when there can be none.
    func newFile(named name: String) -> URL?
    func finished(_ file: URL)
    /// The file, partly written, is of no use; nil when none was made.
    func failed(_ file: URL?, _ why: String)
}

/// Answers marinara-ui://app in the web view that shows the Engine's interface on this phone's own core (#11270): the
/// interface's files from the app (InterfaceFiles), and everything under /api/ from the core (CoreRelay). Any other host
/// is refused, and nothing here reaches the network. No other web view has a handler for the scheme and the app claims it
/// nowhere, so nothing outside this one page can ask.
///
/// Who asks. The phone's core has no password, so a request that reaches it as the interface's own can do anything, and
/// WebKit's request tells neither the frame it came from nor, for a POST without CORS or a picture, its origin. Three
/// things stand between the core and a frame of another site inside the interface (YouTube, Spotify, a sandboxed frame):
///
/// 1. `rule`, a content rule that blocks every request a frame makes to this scheme, whatever its kind, before it leaves
///    the page. It leaves out a frame's document, because the interface shows some of the Engine's own in frames.
/// 2. LocalEngine.decide(), which lets a frame go to such a document only when the interface's main frame sends it there.
/// 3. The key. The app makes one for each web view and gives it to the main frame's first script alone
///    (mobile/core/ios-interface.js), which sends it with the interface's requests. Only a request with the key is the
///    interface's own for the core (Sec-Fetch-Site: same-origin), carries cookies, or uses another method than GET and
///    HEAD. The rest (the interface's pictures, sound and video, and a frame's document) goes to the core with nothing
///    said about where it came from.
///
/// What the core is told of a request is what a browser on this phone would say of a server here: the host is localhost,
/// which is what makes a request this device's own for the Engine, and Origin and Referer, which would name an address
/// the Engine does not know, are left out, as a browser may leave them out of a same-origin request.
@MainActor
final class InterfaceScheme: NSObject, WKURLSchemeHandler {
    nonisolated static let name = "marinara-ui"
    nonisolated static let host = "app"
    nonisolated static let origin = "\(name)://\(host)"
    static let rule = """
        [{"trigger": {"url-filter": "^\(name):", "load-context": ["child-frame"]}, "action": {"type": "block"}},
         {"trigger": {"url-filter": "^\(name)://\(host)/api/", "load-context": ["child-frame"], "resource-type": ["document"]},
          "action": {"type": "ignore-previous-rules"}}]
        """
    /// Where the page's main frame finds the key, and its first script takes it.
    static let keyName = "marinaraInterfaceKey"
    /// mobile/core/ios-interface.js describes the headers and what it asks under `app`.
    private static let keyHeader = "x-marinara-interface"
    private static let bodyHeader = "x-marinara-body"
    nonisolated fileprivate static let streamHeader = "x-marinara-stream"
    /// On a request of the client for an export (lib/file-download.ts): save the answer, under this name when it has none.
    /// The page gets the answer's head with the same header and no body, which ends once the app has the whole answer.
    nonisolated fileprivate static let saveHeader = "x-marinara-save"
    private static let app = "/.app/"
    /// What the core is not told: what this class says itself, and what a page cannot know.
    private static let dropped: Set<String> = [
        keyHeader, bodyHeader, streamHeader, saveHeader, "host", "origin", "referer", "cookie", "content-length", "connection", "transfer-encoding",
        "sec-fetch-site", "sec-fetch-mode", "sec-fetch-dest", "sec-fetch-user",
    ]

    let key: String
    weak var saves: InterfaceSaves?
    /// The address the main frame goes to, once LocalEngine.decide() let it. Its answer may be a file to save.
    var going: URL?
    let files: InterfaceFiles
    private let relay: CoreRelay
    private let cookies: CookieJar
    private let youTube: YouTubePlayer
    private let note: (String) -> Void
    private var replies: [ObjectIdentifier: CoreReply] = [:]
    /// Bodies whose pieces are on their way, by the id the page's script gave them.
    private var bodies: [String: RequestBody] = [:]
    /// Event streams the page reads, by the id its script gave them.
    private var streams: [String: StreamAnswer] = [:]
    /// The names that links gave to what they save, by address.
    private var names: [String: String] = [:]
    private var saving: [ObjectIdentifier: CoreRelay.Exchange] = [:]
    /// For the checks: how many of the interface's own files were asked for.
    private(set) var filesAsked = 0

    init(
        key: String, files: InterfaceFiles, relay: CoreRelay, cookies: CookieJar, youTube: YouTubePlayer,
        note: @escaping (String) -> Void
    ) {
        (self.key, self.files, self.relay, self.cookies, self.youTube, self.note) = (key, files, relay, cookies, youTube, note)
    }

    /// The same for the next web view, with a key of its own.
    func renewed(key: String) -> InterfaceScheme {
        InterfaceScheme(key: key, files: files, relay: relay, cookies: cookies, youTube: youTube, note: note)
    }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        let request = task.request
        let id = ObjectIdentifier(task)
        // Kept until the task ends, so no other task can take its identity meanwhile.
        let reply = CoreReply(task, defaults: [:]) { [weak self] in self?.replies[id] = nil }
        replies[id] = reply
        guard let url = request.url, let path = Self.path(of: url) else {
            note("Refused a request to another host of the interface's scheme")
            return refuse(reply)
        }
        let method = (request.httpMethod ?? "GET").uppercased()
        let reads = method == "GET" || method == "HEAD"
        let own = request.value(forHTTPHeaderField: Self.keyHeader) == key
        // WebKit names the interface's origin itself on a script or a style with a crossorigin attribute.
        let origin = request.value(forHTTPHeaderField: "Origin")
        guard own || (reads && (origin == nil || origin == Self.origin)) else {
            note("Refused a request that did not come from the interface's own page")
            return refuse(reply)
        }
        if path.hasPrefix(Self.app) {
            return own ? answerScript(String(path.dropFirst(Self.app.count)), request, reply, in: webView) : refuse(reply)
        }
        // The main frame's own load, which alone may end as a saved file.
        let isPage = url == going && request.mainDocumentURL == url
        if isPage {
            going = nil
            // What the page before this one still read or sent goes with it.
            streams.values.forEach { $0.leave() }
            streams = [:]
            bodies = [:]
            youTube.leave()
        }
        let bare = String(path.prefix { $0 != "?" })
        guard bare == "/api" || bare.hasPrefix("/api/") else {
            guard reads else { return reply.send(404) }
            filesAsked += 1
            return files.answer(bare, isPage: isPage, headOnly: method == "HEAD", range: request.value(forHTTPHeaderField: "Range"), reply)
        }
        var headers = self.headers(of: request, path: path, own: own)
        var body: RequestBody?
        if own, let coming = request.value(forHTTPHeaderField: Self.bodyHeader) {
            let words = coming.split(separator: " ").map(String.init)
            let pieces = take(words[0])
            body = pieces
            bodies[words[0]] = pieces.ended ? nil : pieces
            if words.count > 1 { headers.append(("Content-Length", words[1])) }
        } else if !reads {
            let whole = request.httpBody ?? Data()
            if !whole.isEmpty { body = RequestBody(whole: whole) }
            headers.append(("Content-Length", String(whole.count)))
        }
        let answer = PageAnswer(reply)
        if own { answer.onCookies = { [weak self] in self?.cookies.take($0, from: path) } }
        if isPage { answer.saveAs = { [weak self] head in self?.file(for: url, head) } }
        if own, let name = request.value(forHTTPHeaderField: Self.saveHeader) {
            answer.isAsked = true
            answer.saveAs = { [weak self] head in self?.file(for: url, head, asked: name) }
        }
        let stream = own ? request.value(forHTTPHeaderField: Self.streamHeader) : nil
        if let stream {
            answer.streamAs = { [weak self] in
                let answer = StreamAnswer { self?.streams[stream] = nil }
                self?.streams[stream] = answer
                return answer
            }
        }
        let exchange = relay.request(method, path, headers: headers, body: body, to: answer)
        // Weak, since the exchange holds the answer; while it runs, the relay holds it.
        let leave = { [weak exchange] in exchange?.cancel() ?? () }
        answer.onLeave = leave
        reply.onStop = leave
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {
        replies.removeValue(forKey: ObjectIdentifier(task))?.stopped()
    }

    /// Saves what an address of the interface answers, for a link with a download attribute.
    func save(_ url: URL) {
        guard let path = Self.path(of: url) else { return }
        guard path.hasPrefix("/api/") else {
            // One of the interface's own pictures.
            guard let from = files.file(at: String(path.prefix { $0 != "?" })) else { return }
            guard let to = saves?.newFile(named: names.removeValue(forKey: url.absoluteString) ?? from.lastPathComponent) else { return }
            do { try FileManager.default.copyItem(at: from, to: to) } catch { return saves?.failed(to, error.localizedDescription) ?? () }
            saves?.finished(to)
            return
        }
        let answer = SaveAnswer { [weak self] head in self?.file(for: url, head) }
        let id = ObjectIdentifier(answer)
        answer.onOver = { [weak self] in self?.saving[id] = nil }
        saving[id] = relay.request("GET", path, headers: headers(of: URLRequest(url: url), path: path, own: true), body: nil, to: answer)
    }

    /// The interface goes: what it was saving or reading stops.
    func close() {
        saving.values.forEach { $0.cancel() }
        streams.values.forEach { $0.leave() }
        (saving, streams) = ([:], [:])
        youTube.leave()
    }

    /// The file an answer is saved in, named as WebKit names a download: by the link, the answer or the address. A name
    /// the page `asked` for, which it writes as in an address, comes before the address's.
    private func file(for url: URL, _ head: AnswerHead, asked: String? = nil) -> FileAnswer? {
        let headers = Dictionary(head.headers.map { ($0.name, $0.value) }) { first, _ in first }
        let suggested = head.value("content-disposition")?.contains("filename") == true ? nil : asked
        // The Engine writes a name with other letters as in an address too.
        let name = suggested ?? HTTPURLResponse(url: url, statusCode: head.status, httpVersion: nil, headerFields: headers)?.suggestedFilename
        guard let saves, let file = saves.newFile(
            named: names.removeValue(forKey: url.absoluteString) ?? name.map { $0.removingPercentEncoding ?? $0 } ?? "download")
        else { return nil }
        return FileAnswer(file, saves)
    }

    private func refuse(_ reply: CoreReply) {
        reply.send(403, ["Cache-Control": "no-store"])
    }

    /// The path and query of an address of the interface, exactly as the page wrote them; nil for any other host.
    private static func path(of url: URL) -> String? {
        let text = url.absoluteString
        guard text.hasPrefix(origin) else { return nil }
        let path = text.dropFirst(origin.count).prefix { $0 != "#" }
        return path.first == "/" ? String(path) : nil
    }

    private func headers(of request: URLRequest, path: String, own: Bool) -> [(String, String)] {
        var headers = [("Host", "localhost")]
        for (name, value) in request.allHTTPHeaderFields ?? [:] where !Self.dropped.contains(name.lowercased()) {
            headers.append((name, value))
        }
        guard own else { return headers }
        headers.append(("Sec-Fetch-Site", "same-origin"))
        if let cookie = cookies.header(for: path) { headers.append(("Cookie", cookie)) }
        return headers
    }

    /// What the interface's script asks of the app itself.
    private func answerScript(_ call: String, _ request: URLRequest, _ reply: CoreReply, in webView: WKWebView) {
        let bytes = request.httpBody ?? Data()
        if call == "youtube" { return reply.send(youTube.answer(bytes, from: webView) ? 204 : 400) }
        if call == "name" {
            // Of the link clicked last alone: a name is asked for right after.
            let link = (try? JSONSerialization.jsonObject(with: bytes)) as? [String: String]
            names = [:]
            if let url = link?["url"], let name = link?["name"] { names[url] = name }
            return reply.send(204)
        }
        let parts = call.split(separator: "?")
        if parts[0].hasPrefix("stream/") {
            guard let stream = streams[String(parts[0].dropFirst("stream/".count))] else { return reply.send(410) }
            guard parts.last == "stop" else { return stream.next(reply) }
            stream.leave()
            return reply.send(204)
        }
        guard parts[0].hasPrefix("body/") else { return reply.send(404) }
        let id = String(parts[0].dropFirst("body/".count))
        let body = take(id)
        guard parts.last != "failed" else {
            bodies[id] = nil
            body.breakOff()
            return reply.send(204)
        }
        guard parts.last != "over" else {
            // It may be here before the body's request and its first piece.
            bodies[id] = body
            return body.whenOver { whole in reply.send(whole ? 204 : 410) }
        }
        guard body.takesMore else {
            bodies[id] = nil
            return reply.send(410)
        }
        let last = parts.last == "end"
        // An empty body may end before its request is here, which takes it then.
        bodies[id] = last && body.isRead ? nil : body
        body.add(bytes, last: last) { reply.send(204) }
    }

    /// The body with an id, whether its request or its first piece came first.
    private func take(_ id: String) -> RequestBody {
        bodies[id] ?? RequestBody()
    }
}

/// An answer of the core on its way to the page. WebKit takes every piece at once, whatever the page has read.
private final class PageAnswer: AnswerSink {
    /// What takes the answer's cookies, for a request of the interface's own.
    var onCookies: (([String]) -> Void)?
    /// The file to save the answer in, for a load of the main frame and for an export.
    var saveAs: ((AnswerHead) -> FileAnswer?)?
    /// The page asked for the save, so any answer that is no failure is a file, and the page hears when the app has it.
    var isAsked = false
    /// Where an event stream goes, for a request whose sender reads it by calls of its own.
    var streamAs: (() -> StreamAnswer)?
    /// Ends the request, once the page has left the stream.
    var onLeave: (() -> Void)?
    private let reply: CoreReply
    private var headed = false
    /// What takes the rest of the answer in the page's place.
    private var rest: AnswerSink?

    init(_ reply: CoreReply) {
        self.reply = reply
    }

    func head(_ head: AnswerHead) {
        onCookies?(head.headers.filter { $0.name.lowercased() == "set-cookie" }.map(\.value))
        // A load of the page that answers with a file, such as the Engine's backup link (which works for one request),
        // is saved from this same answer, and the page stays where it was: WebKit starts no download from this scheme.
        if !isAsked, head.isFile, let file = saveAs?(head) {
            rest = file
            reply.fail(URLError(.cancelled))
            return file.head(head)
        }
        headed = true
        var headers: [String: String] = [:]
        for (name, value) in head.headers where !["set-cookie", "connection", "transfer-encoding", "keep-alive"].contains(name.lowercased()) {
            headers[name] = headers[name].map { "\($0), \(value)" } ?? value
        }
        if head.value("content-type")?.hasPrefix("text/event-stream") == true, let stream = streamAs?() {
            rest = stream
            stream.onLeave = onLeave
            headers[InterfaceScheme.streamHeader] = "1"
            return reply.send(head.status, headers)
        }
        if isAsked, (200..<300).contains(head.status), let file = saveAs?(head) {
            rest = file
            // As a download does, it goes on when the page that asked goes.
            reply.onStop = nil
            headers = headers.filter { $0.key.lowercased() != "content-length" }
            headers[InterfaceScheme.saveHeader] = "1"
            file.head(head)
        }
        reply.head(head.status, headers)
    }

    func piece(_ bytes: Data, taken: @escaping () -> Void) {
        if let rest { return rest.piece(bytes, taken: taken) }
        reply.piece(bytes)
        taken()
    }

    func end() {
        rest?.end()
        // Nothing for a reply that is over: a page's load, and an event stream's head.
        reply.end()
    }

    func fail(_ why: String) {
        rest?.fail(why)
        guard !headed else { return reply.fail(URLError(.networkConnectionLost)) }
        let json = (try? JSONSerialization.data(withJSONObject: ["error": why])) ?? Data()
        reply.send(502, ["Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store"], json)
    }
}

/// An event stream on its way to the page's script, which asks for what has come with one call after another
/// (stream/<id>). Each call's answer ends: WebKit keeps a piece that reaches the page between two of its reads until the
/// next piece comes, or the answer's end, so of a reply that streams as one open answer the last words before a pause
/// came late, now and then or, from a page that reads slowly, most of the time. It also holds a stream back that the page
/// does not read: the core is asked for more only when the page has taken what there is.
private final class StreamAnswer: AnswerSink {
    var onLeave: (() -> Void)?
    private let over: () -> Void
    private var waiting: CoreReply?
    private var bytes = Data()
    private var taken: [() -> Void] = []
    private var delivering = false
    /// 204 once the stream has ended, 502 when it broke off.
    private var ended: Int?

    init(_ over: @escaping () -> Void) {
        self.over = over
    }

    /// The page's call for what comes next, one at a time: 200 with bytes, or the end.
    func next(_ reply: CoreReply) {
        waiting = reply
        // The page itself went.
        reply.onStop = { [weak self] in self?.leave() }
        deliver()
    }

    /// The page reads no more.
    func leave() {
        waiting?.send(204)
        waiting = nil
        over()
        let unread = taken
        (bytes, taken) = (Data(), [])
        if ended == nil { onLeave?() }
        // The relay counts what the page has not read as held until now. The exchange is over, so nothing more is asked for.
        unread.forEach { $0() }
    }

    func head(_ head: AnswerHead) {}

    func piece(_ bytes: Data, taken: @escaping () -> Void) {
        self.bytes.append(bytes)
        self.taken.append(taken)
        deliver()
    }

    func end() {
        ended = 204
        deliver()
    }

    func fail(_ why: String) {
        ended = 502
        deliver()
    }

    /// Answers the page's call with everything there is: the pieces of one turn of the main thread go together.
    private func deliver() {
        guard !delivering, waiting != nil, !bytes.isEmpty || ended != nil else { return }
        delivering = true
        DispatchQueue.main.async { [self] in
            delivering = false
            guard let reply = waiting else { return }
            waiting = nil
            guard bytes.isEmpty else {
                reply.send(200, ["Cache-Control": "no-store"], bytes)
                let taken = taken
                (bytes, self.taken) = (Data(), [])
                return taken.forEach { $0() }
            }
            reply.send(ended ?? 204)
            over()
        }
    }
}

/// An answer to save, once its head says that there is one: a file for a 2xx, and a failure for anything else.
private final class SaveAnswer: AnswerSink {
    var onOver: (() -> Void)?
    private let open: (AnswerHead) -> FileAnswer?
    private var file: FileAnswer?

    init(_ open: @escaping (AnswerHead) -> FileAnswer?) {
        self.open = open
    }

    func head(_ head: AnswerHead) {
        file = open(head)
        file?.head(head)
    }

    func piece(_ bytes: Data, taken: @escaping () -> Void) {
        if let file { file.piece(bytes, taken: taken) } else { taken() }
    }

    func end() {
        file?.end()
        onOver?()
    }

    func fail(_ why: String) {
        file?.fail(why)
        onOver?()
    }
}

/// Writes an answer into a file, a piece at a time: the next is asked for once the last is written.
private final class FileAnswer: AnswerSink {
    private let file: URL
    private let saves: InterfaceSaves
    private let writer = DispatchQueue(label: "net.marinaraengine.app.save", qos: .userInitiated)
    // On the writer's queue only.
    private var handle: FileHandle?
    private var failure: String?

    init(_ file: URL, _ saves: InterfaceSaves) {
        (self.file, self.saves) = (file, saves)
    }

    func head(_ head: AnswerHead) {
        writer.async { [self] in
            guard (200..<300).contains(head.status) else { return failure = "The Engine answered \(head.status)" }
            do {
                try Data().write(to: file)
                handle = try FileHandle(forWritingTo: file)
            } catch { failure = error.localizedDescription }
        }
    }

    func piece(_ bytes: Data, taken: @escaping () -> Void) {
        writer.async { [self] in
            if failure == nil {
                do { try handle?.write(contentsOf: bytes) } catch { failure = error.localizedDescription }
            }
            DispatchQueue.main.async(execute: taken)
        }
    }

    func end() {
        over(nil)
    }

    func fail(_ why: String) {
        over(why)
    }

    private func over(_ why: String?) {
        writer.async { [self] in
            do { try handle?.close() } catch { failure = failure ?? error.localizedDescription }
            let failure = failure ?? why
            DispatchQueue.main.async { [self] in
                if let failure { saves.failed(file, failure) } else { saves.finished(file) }
            }
        }
    }
}

private extension AnswerHead {
    /// Whether a page's load with this answer is a file to save, as a browser tells: the Engine says so, or it is of a
    /// type a page cannot show.
    var isFile: Bool {
        guard (200..<300).contains(status) else { return false }
        if value("content-disposition")?.lowercased().hasPrefix("attachment") == true { return true }
        let type = value("content-type")?.lowercased() ?? ""
        return !["text/", "image/", "audio/", "video/", "application/json", "application/pdf"].contains { type.hasPrefix($0) }
    }
}
