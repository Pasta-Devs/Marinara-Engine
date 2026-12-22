#if DEBUG
import Network
import UIKit
import WebKit

/// A test hook for the UI test (AppUITests), in debug builds only: release builds compile none of this file, and the
/// Mobile App workflow checks that a release build holds none of its text. It starts only when the app is launched
/// with MARINARA_DRIVER_PORT in its environment, and then answers HTTP on that port on the loopback interface:
///
///   POST /js     {"target": "engine" | "connect", "script": "<a function body>"}  runs it in that page, like the
///                page's own script, and answers {"value": ...} or {"error": "..."}
///   GET  /state  what the app shows, its log lines, the files that reached the save dialog and the status bar
///   POST /kill   ends the Engine page's process, as iOS does when memory runs short
///   POST /show-connect  shows the connect screen, as Change server does (the test checks the quick action itself once)
///   POST /download {"url": "..."}  downloads that address in the Engine's web view as the app's own download, past
///                the check of who offered it, so that only the check of where its answer came from applies
///
/// The UI test taps, types and reads the screen itself; this is for what it cannot see: the pages' scripts and the
/// app's own state.
enum DebugDriver {
    private static var listener: NWListener?

    static func startIfAsked(main: MainViewController) {
        guard let text = ProcessInfo.processInfo.environment["MARINARA_DRIVER_PORT"],
              let port = UInt16(text).flatMap(NWEndpoint.Port.init(rawValue:))
        else { return }
        let parameters = NWParameters.tcp
        parameters.requiredInterfaceType = .loopback
        parameters.allowLocalEndpointReuse = true
        guard let listener = try? NWListener(using: parameters, on: port) else { return }
        listener.newConnectionHandler = { connection in
            connection.start(queue: .main)
            receive(connection, Data(), main: main)
        }
        listener.start(queue: .main)
        self.listener = listener
        Trace.note("The test driver listens on port \(text)")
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
            let length = lines.dropFirst().compactMap { line -> Int? in
                let pair = line.split(separator: ":", maxSplits: 1)
                guard pair.count == 2, pair[0].lowercased() == "content-length" else { return nil }
                return Int(pair[1].trimmingCharacters(in: .whitespaces))
            }.first ?? 0
            let body = data[end.upperBound...]
            guard body.count >= length else { return nil }
            method = String(parts[0])
            path = String(parts[1])
            self.body = Data(body.prefix(length))
        }
    }

    private static func receive(_ connection: NWConnection, _ buffer: Data, main: MainViewController) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 1 << 20) { data, _, complete, error in
            var buffer = buffer
            if let data { buffer.append(data) }
            if let request = Request(buffer) {
                handle(request, main: main) { status, value in reply(connection, status, value) }
            } else if complete || error != nil {
                connection.cancel()
            } else {
                receive(connection, buffer, main: main)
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

    private static func handle(_ request: Request, main: MainViewController, _ reply: @escaping (Int, [String: Any]) -> Void) {
        switch (request.method, request.path) {
        case ("GET", "/state"):
            reply(200, state(main))
        case ("POST", "/js"):
            let input = (try? JSONSerialization.jsonObject(with: request.body)) as? [String: Any] ?? [:]
            let webView = input["target"] as? String == "connect" ? main.connect.webView : main.engine?.webView
            guard let webView, let script = input["script"] as? String else {
                return reply(404, ["error": "That page is not open"])
            }
            webView.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
                switch result {
                case let .success(value):
                    reply(200, ["value": value])
                case let .failure(error):
                    let message = (error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? error.localizedDescription
                    reply(200, ["error": "\(message)"])
                }
            }
        case ("POST", "/kill"):
            let kill = NSSelectorFromString("_killWebContentProcess")
            guard let webView = main.engine?.webView, webView.responds(to: kill) else {
                return reply(404, ["error": "No Engine page to end"])
            }
            webView.perform(kill)
            reply(200, ["killed": true])
        case ("POST", "/show-connect"):
            main.showConnectScreen(reason: nil)
            reply(200, ["shown": true])
        case ("POST", "/download"):
            let input = (try? JSONSerialization.jsonObject(with: request.body)) as? [String: Any] ?? [:]
            guard let engine = main.engine, let url = (input["url"] as? String).flatMap(URL.init(string:)) else {
                return reply(404, ["error": "No Engine page or no address"])
            }
            engine.startDownload(url)
            reply(200, ["started": true])
        default:
            reply(404, ["error": "No such request"])
        }
    }

    private static func state(_ main: MainViewController) -> [String: Any] {
        let style = main.view.window?.windowScene?.statusBarManager?.statusBarStyle
        let insets = main.view.safeAreaInsets
        var presented = ""
        if var top = main.presentedViewController ?? main.engine?.presentedViewController {
            while let next = top.presentedViewController { top = next }
            presented = String(describing: type(of: top))
        }
        return [
            "front": main.engine == nil ? "connect" : "engine",
            "engineURL": main.engine?.webView.url?.absoluteString ?? "",
            "engineUserScripts": main.engine?.webView.configuration.userContentController.userScripts.count ?? -1,
            "engineTop": main.engine.map { $0.webView.convert(CGPoint.zero, to: nil).y } ?? -1,
            "statusBarText": style == .darkContent ? "dark" : style == .lightContent ? "light" : "default",
            "presented": presented,
            "safeArea": ["top": insets.top, "left": insets.left, "bottom": insets.bottom, "right": insets.right],
            "rememberedPasswords": URLCredentialStorage.shared.allCredentials.count,
            "lines": Trace.lines,
            "reached": SavedFiles.reached,
            // MEASUREMENT ONLY (#11270, the relay spike): today's app's processes and memory, beside the spike's.
            "enginePid": RelaySpike.pid(of: main.engine?.webView),
            "connectPid": RelaySpike.pid(of: main.connect.webView),
            "appPid": Int(getpid()),
            "footprintMiB": RelaySpike.footprintMiB(),
            "processStart": RelaySpike.processStart(),
        ]
    }
}
#endif
