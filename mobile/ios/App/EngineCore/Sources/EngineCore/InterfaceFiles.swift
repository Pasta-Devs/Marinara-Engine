import Foundation

/// The interface's own files on this phone: the client build in the app (mobile/build-client.mjs), answered without the
/// core, so the first screen does not wait for it. The rules are the computer's (platform/client-static-config.ts), as in
/// Android's InterfaceFiles.java: the same headers, which the build writes from the server's code, index.html for a page
/// that is no file, and a 404 for a script that is gone.
final class InterfaceFiles {
    private let folder: URL
    /// What the Engine sends with every answer. Only a check changes it, before the page loads.
    var common: [String: String]
    /// Reads the files, off the main thread, several at a time: the client's start asks for 300.
    private let reader = DispatchQueue(label: "net.marinaraengine.app.interface-files", qos: .userInitiated, attributes: .concurrent)

    /// `folder` holds the client's files in files/ and their headers in headers.json.
    init?(folder: URL) {
        guard let data = try? Data(contentsOf: folder.appendingPathComponent("headers.json")),
              let headers = (try? JSONSerialization.jsonObject(with: data)) as? [String: String]
        else { return nil }
        common = headers
        self.folder = folder.appendingPathComponent("files", isDirectory: true)
    }

    /// The file at a path of the interface's address, as the request has it (escaped, without its query); nil when the
    /// path leads anywhere else or there is none.
    func file(at path: String) -> URL? {
        let names = path.split(separator: "/", omittingEmptySubsequences: true).map { $0.removingPercentEncoding ?? "" }
        guard !names.contains(where: { $0.isEmpty || $0.hasPrefix(".") || $0.contains("/") || $0.contains("\0") }) else { return nil }
        let file = names.isEmpty ? folder.appendingPathComponent("index.html") : names.reduce(folder) { $0.appendingPathComponent($1) }
        var isFolder: ObjCBool = false
        return FileManager.default.fileExists(atPath: file.path, isDirectory: &isFolder) && !isFolder.boolValue ? file : nil
    }

    /// Answers GET or HEAD. `isPage` tells the web view's own page from what it loads: only a page falls back to
    /// index.html. `range` is the request's Range header, which WebKit sends for audio and video.
    func answer(_ path: String, isPage: Bool, headOnly: Bool, range: String?, _ reply: CoreReply) {
        reader.async { [self] in
            let asset = path.hasPrefix("/assets/")
            guard let file = file(at: path) ?? (isPage && !asset ? file(at: "/") : nil),
                  let data = try? Data(contentsOf: file, options: .mappedIfSafe)
            else {
                return reply.send(404, common.merging(["Content-Type": "application/json; charset=utf-8"]) { $1 }, Data(#"{"error":"Not Found"}"#.utf8))
            }
            var headers = common
            headers["Content-Type"] = Self.types[file.pathExtension.lowercased()] ?? "application/octet-stream"
            headers["Accept-Ranges"] = "bytes"
            // Vite names every file in assets/ after its content.
            if asset { headers["Cache-Control"] = "public, max-age=31536000, immutable" }
            else if ["html", "json"].contains(file.pathExtension) { headers["Cache-Control"] = "no-store" }
            guard let range, let part = Self.part(range, of: data.count) else {
                headers["Content-Length"] = String(data.count)
                return reply.send(200, headers, headOnly ? Data() : data)
            }
            guard !part.isEmpty else { return reply.send(416, headers.merging(["Content-Range": "bytes */\(data.count)"]) { $1 }) }
            headers["Content-Range"] = "bytes \(part.lowerBound)-\(part.upperBound - 1)/\(data.count)"
            headers["Content-Length"] = String(part.count)
            reply.send(206, headers, headOnly ? Data() : data[part])
        }
    }

    /// The bytes one range asks for, empty when there are none there; nil for what is no single range, which gets the
    /// whole file, as HTTP allows.
    private static func part(_ range: String, of size: Int) -> Range<Int>? {
        guard let match = range.wholeMatch(of: #/bytes=(\d*)-(\d*)/#) else { return nil }
        switch (Int(match.1), Int(match.2)) {
        case let (start?, end): return start < size && start <= end ?? start ? start..<min(end ?? size - 1, size - 1) + 1 : 0..<0
        case let (nil, last?): return max(0, size - last)..<size
        default: return nil
        }
    }

    private static let types = [
        "css": "text/css; charset=utf-8", "gif": "image/gif", "html": "text/html; charset=utf-8", "jpg": "image/jpeg",
        "js": "text/javascript; charset=utf-8", "json": "application/json; charset=utf-8", "md": "text/markdown; charset=utf-8",
        "mp4": "video/mp4", "png": "image/png", "svg": "image/svg+xml", "wasm": "application/wasm", "webp": "image/webp",
        "woff": "font/woff", "woff2": "font/woff2",
    ]
}
