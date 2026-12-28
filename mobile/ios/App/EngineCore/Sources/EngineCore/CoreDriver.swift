#if DEBUG
import Foundation
import Network
import WebKit

/// The checks' HTTP server, in debug builds only: one JSON request a connection, on the loopback interface. The app's
/// DebugDriver answers the UI test with it, and Mac/main.swift the check of the core's files on a Mac.
@MainActor
public final class DriverServer {
    public typealias Reply = (Int, [String: Any]) -> Void
    /// Answers a request's method, path and JSON body.
    public typealias Handler = @MainActor (String, String, [String: Any], @escaping Reply) -> Void

    private let listener: NWListener
    private let handler: Handler

    public init?(port text: String, _ handler: @escaping Handler) {
        guard let port = UInt16(text).flatMap(NWEndpoint.Port.init(rawValue:)) else { return nil }
        let parameters = NWParameters.tcp
        parameters.requiredInterfaceType = .loopback
        parameters.allowLocalEndpointReuse = true
        guard let listener = try? NWListener(using: parameters, on: port) else { return nil }
        self.listener = listener
        self.handler = handler
        listener.newConnectionHandler = { [weak self] connection in
            connection.start(queue: .main)
            MainActor.assumeIsolated { self?.receive(connection, Data()) }
        }
        listener.start(queue: .main)
    }

    private struct Request {
        let method: String
        let path: String
        let body: Data

        /// A whole request, or nil while part of it has not come yet.
        init?(_ data: Data) {
            guard let end = data.range(of: Data("\r\n\r\n".utf8)) else { return nil }
            let lines = String(decoding: data[..<end.lowerBound], as: UTF8.self).components(separatedBy: "\r\n")
            let parts = lines.first?.split(separator: " ") ?? []
            guard parts.count >= 2 else { return nil }
            // A length that is no whole number, or a negative one, counts as none.
            let length = lines.dropFirst().compactMap { line -> Int? in
                let pair = line.split(separator: ":", maxSplits: 1)
                guard pair.count == 2, pair[0].lowercased() == "content-length" else { return nil }
                return UInt32(pair[1].trimmingCharacters(in: .whitespaces)).map(Int.init)
            }.first ?? 0
            let body = data[end.upperBound...]
            guard body.count >= length else { return nil }
            method = String(parts[0])
            path = String(parts[1])
            self.body = Data(body.prefix(length))
        }
    }

    private func receive(_ connection: NWConnection, _ buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 1 << 20) { data, _, complete, error in
            MainActor.assumeIsolated {
                var buffer = buffer
                if let data { buffer.append(data) }
                if let request = Request(buffer) {
                    let input = (try? JSONSerialization.jsonObject(with: request.body)) as? [String: Any] ?? [:]
                    self.handler(request.method, request.path, input) { Self.reply(connection, $0, $1) }
                } else if complete || error != nil {
                    connection.cancel()
                } else {
                    self.receive(connection, buffer)
                }
            }
        }
    }

    private static func reply(_ connection: NWConnection, _ status: Int, _ value: [String: Any]) {
        let json = JSONSerialization.isValidJSONObject(value) ? value : ["value": String(describing: value)]
        let body = (try? JSONSerialization.data(withJSONObject: json)) ?? Data("{}".utf8)
        let head = "HTTP/1.1 \(status) \(status == 200 ? "OK" : "Not Found")\r\nContent-Type: application/json\r\n"
            + "Content-Length: \(body.count)\r\nConnection: close\r\n\r\n"
        connection.send(content: Data(head.utf8) + body, completion: .contentProcessed { _ in connection.cancel() })
    }

    /// Runs a request's "script", a function body, in a page, like the page's own script, and answers {"value"} or
    /// {"error"}. A request may bring a text in "given", which the body finds under that name.
    public static func run(_ input: [String: Any], in webView: WKWebView, _ reply: @escaping Reply) {
        let script = input["script"] as? String ?? ""
        let given = (input["given"] as? String).map { ["given": $0] } ?? [:]
        webView.callAsyncJavaScript(script, arguments: given, in: nil, in: .page) { result in
            switch result {
            case let .success(value):
                reply(200, ["value": value])
            case let .failure(error):
                let message = (error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription
                reply(200, ["error": "\(message)"])
            }
        }
    }
}

/// What the checks of the core's page (mobile/scripts/ios-device-files.mjs and ios-http.mjs) ask of it, through the
/// driver:
///
///   POST /core/start {"folder": "..."}  makes the page from a folder, or from the app's own copy without one
///   POST /core/js    {"script": "<a function body>", "given": "<a text for it>"}  runs it in the page
///   GET  /core/state the app's and the page's process ids, the data's folder and the page's address
///   POST /core/reload      loads the page again, in the same web view
///   POST /core/frames      lets the page load frames and go elsewhere, so that only the key stands before the plugins
///   POST /core/files-fault {"folderSync": bool, "write": bool, "open": "ENOSPC"}  makes every folder's sync fail, as on
///                          a failing disk, every write pause in its middle, or the data folder fail to open, with that
///                          code; also before a page is started, for the Engine that the connect screen starts
@available(iOS 17.4, macOS 14.4, *)
@MainActor
public final class CoreDriver {
    private let files: DeviceFilesPlugin
    private let http: HostHttpPlugin
    private let secrets: SecretsPlugin
    private let own: URL?
    private let show: (CorePage) -> Void
    private let note: (String) -> Void
    private var page: CorePage?

    /// `own` is the app's copy of the page's files; `show` puts the page's view in the window.
    public init(
        files: DeviceFilesPlugin, http: HostHttpPlugin, secrets: SecretsPlugin, own: URL?, note: @escaping (String) -> Void,
        show: @escaping (CorePage) -> Void
    ) {
        self.files = files
        self.http = http
        self.secrets = secrets
        self.own = own
        self.note = note
        self.show = show
    }

    public func answer(_ method: String, _ path: String, _ input: [String: Any], _ reply: @escaping DriverServer.Reply) {
        if (method, path) == ("POST", "/core/start") {
            guard let folder = (input["folder"] as? String).map({ URL(fileURLWithPath: $0) }) ?? own else {
                return reply(404, ["error": "The app holds no core page"])
            }
            let page = CorePage(folder: folder, plugins: [files, http, secrets], note: note)
            self.page = page
            show(page)
            page.load()
            return reply(200, ["started": true])
        }
        if (method, path) == ("POST", "/core/files-fault") {
            return files.misbehave(
                folderSyncFails: input["folderSync"] as? Bool ?? false, pausesWrites: input["write"] as? Bool ?? false,
                openFails: input["open"] as? String
            ) { reply(200, ["set": true]) }
        }
        guard let page else { return reply(404, ["error": "The core's page is not started"]) }
        switch (method, path) {
        case ("POST", "/core/js"):
            DriverServer.run(input, in: page.webView, reply)
        case ("GET", "/core/state"):
            let process = page.webView.value(forKey: "_webProcessIdentifier") as? NSNumber
            reply(200, [
                "app": Int(getpid()), "page": process?.intValue ?? 0, "data": files.folder,
                "address": page.webView.url?.absoluteString ?? "", "loading": page.webView.isLoading,
            ])
        case ("POST", "/core/reload"):
            page.load()
            reply(200, ["started": true])
        case ("POST", "/core/frames"):
            page.webView.navigationDelegate = nil
            reply(200, ["allowed": true])
        default:
            reply(404, ["error": "No such request"])
        }
    }
}
#endif
