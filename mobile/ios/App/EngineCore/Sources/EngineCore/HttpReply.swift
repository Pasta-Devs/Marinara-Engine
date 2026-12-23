import Foundation

/// The answer to one HTTP/1.1 request, read from the bytes of its connection as they come. Nothing here knows of the
/// network: `add` takes what a read of the connection brought, `head` and `piece` give what is whole so far.
///
/// The other end is not trusted. Everything before the body has a limit, and so has every line between the body's
/// chunks. A line that does not end in CRLF, a header that goes on in the next line, a length that is no number or too
/// large, and lengths that contradict each other all end the exchange with an error. Node's fetch refuses all of these
/// too.
struct HttpReply {
    struct Head: Encodable {
        let status: Int
        let statusText: String
        /// Every header as received, a repeated name as separate pairs, in order.
        let headers: [[String]]
        /// Whether a body follows, which may turn out empty.
        let body: Bool
        /// The IP address at the other end, which the connection knows.
        var reachedAddress: String?
    }

    enum Step {
        /// What came of the body.
        case piece(Data)
        /// Nothing yet: the connection has to bring more.
        case more
        case end
    }

    /// The most bytes of one line, and of all the lines before the body together: the 1xx answers, the status line and
    /// the headers. Node's fetch takes 16 KiB in all.
    private static let lineLimit = 16 << 10
    private static let headLimit = 64 << 10
    /// The most bytes of the line that gives a chunk's size, with its extensions.
    private static let sizeLineLimit = 4 << 10

    private enum Framing {
        case length(Int64)
        case chunkSize
        case chunk(Int64)
        case chunkEnd
        case trailers
        case untilEnd
        case done
    }

    /// Set once the other end has closed: no more bytes come.
    var ended = false

    private let isHead: Bool
    private var bytes = Data()
    /// How many of `bytes`, from the start, hold no line feed.
    private var searched = 0
    /// How many bytes the lines read now may still take together.
    private var room = Self.headLimit
    private var status: (code: Int, text: String)?
    private var headers: [(name: String, value: String)] = []
    private var framing = Framing.done
    /// An error found behind good bytes, which go to the page first.
    private var failure: HostHttpFailure?

    /// `isHead`: the request was a HEAD, whose answer has no body, whatever its headers say.
    init(isHead: Bool) {
        self.isHead = isHead
    }

    mutating func add(_ data: Data) {
        if bytes.isEmpty { bytes = data } else { bytes.append(data) }
    }

    /// The final answer's status and headers, or nil while they are not whole. 1xx answers are read and dropped.
    mutating func head() throws -> Head? {
        while let line = try line(Self.lineLimit) {
            guard let status else {
                status = try Self.status(of: line)
                continue
            }
            guard line.isEmpty else {
                headers.append(try Self.header(of: line))
                continue
            }
            if status.code < 200 {
                self.status = nil
                headers = []
                continue
            }
            // The statuses that carry no content, as fetch's Response has them (NULL_BODY_STATUSES in host-http.ts).
            let hasBody = !isHead && ![204, 205, 304].contains(status.code)
            if hasBody { framing = try framed() }
            return Head(status: status.code, statusText: status.text, headers: headers.map { [$0.name, $0.value] }, body: hasBody)
        }
        if ended { throw Self.failure("The server closed the connection before its answer was whole") }
        return nil
    }

    /// What there is of the body, without waiting for more once something is there. The bytes of a piece all come from
    /// one read of the connection.
    mutating func piece() throws -> Step {
        if let failure { throw failure }
        var piece = Data()
        do {
            while try step(&piece) {}
        } catch let error as HostHttpFailure {
            guard !piece.isEmpty else { throw error }
            failure = error
        }
        if !piece.isEmpty { return .piece(piece) }
        if case .done = framing { return .end }
        if ended { throw Self.failure("The server closed the connection before the reply was whole") }
        return .more
    }

    /// Reads one part of the body on. False when that takes more bytes, or when the body is over.
    private mutating func step(_ piece: inout Data) throws -> Bool {
        switch framing {
        case .done:
            return false
        case .untilEnd:
            move(.max, to: &piece)
            if ended { framing = .done }
            return false
        case let .length(left):
            let rest = left - move(left, to: &piece)
            framing = rest == 0 ? .done : .length(rest)
            return false
        case .chunkSize:
            room = Self.sizeLineLimit
            guard let line = try line(Self.sizeLineLimit) else { return false }
            let size = try Self.chunkSize(of: line)
            framing = size == 0 ? .trailers : .chunk(size)
            room = Self.headLimit
        case let .chunk(left):
            let rest = left - move(left, to: &piece)
            framing = rest == 0 ? .chunkEnd : .chunk(rest)
            return rest == 0
        case .chunkEnd:
            guard bytes.count >= 2 else { return false }
            guard bytes.starts(with: [13, 10]) else { throw Self.failure("A chunk of the reply is longer than the size it gave") }
            bytes = bytes.dropFirst(2)
            framing = .chunkSize
        case .trailers:
            guard let line = try line(Self.lineLimit) else { return false }
            // The headers after the last chunk are checked like the ones before the body, and dropped.
            if line.isEmpty { framing = .done } else { _ = try Self.header(of: line) }
        }
        return true
    }

    /// Moves up to `most` bytes to `piece` and says how many.
    @discardableResult
    private mutating func move(_ most: Int64, to piece: inout Data) -> Int64 {
        let part = bytes.prefix(Int(clamping: most))
        bytes = bytes.dropFirst(part.count)
        if piece.isEmpty { piece = part } else { piece.append(part) }
        return Int64(part.count)
    }

    /// The next line without its CRLF, or nil while it is not whole.
    private mutating func line(_ limit: Int) throws -> Data? {
        let end = bytes.dropFirst(searched).firstIndex(of: 10)
        let length = end.map { $0 - bytes.startIndex } ?? bytes.count
        guard length <= limit, length < room else { throw Self.failure("The server's answer has a line, or headers, too long to read") }
        guard let end else {
            searched = length
            return nil
        }
        let line = bytes[..<end]
        bytes = bytes[(end + 1)...]
        searched = 0
        room -= length + 1
        guard line.last == 13, !line.dropLast().contains(13) else {
            throw Self.failure("A line of the server's answer does not end as HTTP's lines do")
        }
        return line.dropLast()
    }

    // MARK: What a line says

    private static func failure(_ message: String) -> HostHttpFailure {
        HostHttpFailure("UND_ERR_SOCKET", message)
    }

    /// The final status is 200 to 599, as the contract has it. A 101 leaves HTTP for a protocol nobody asked for.
    private static func status(of line: Data) throws -> (code: Int, text: String) {
        let line = Array(line)
        guard line.count >= 12, line.starts(with: "HTTP/1.".utf8), line[7] == 48 || line[7] == 49, line[8] == 32,
              line[9..<12].allSatisfy(isDigit), line.count == 12 || line[12] == 32, line.allSatisfy(isText),
              let code = Int(String(decoding: line[9..<12], as: UTF8.self))
        else { throw failure("The server did not answer in HTTP/1.1") }
        guard (100...599).contains(code), code != 101 else { throw failure("The server answered with status \(code)") }
        return (code, latin1(line.dropFirst(13)))
    }

    private static func header(of line: Data) throws -> (name: String, value: String) {
        guard let colon = line.firstIndex(of: 58), colon > line.startIndex, line[..<colon].allSatisfy(isToken),
              line[colon...].allSatisfy(isText)
        else { throw failure("A header line of the server's answer is not a name and a value") }
        var value = line[(colon + 1)...]
        while let first = value.first, isBlank(first) { value = value.dropFirst() }
        while let last = value.last, isBlank(last) { value = value.dropLast() }
        return (latin1(line[..<colon]), latin1(value))
    }

    /// How the body ends, from the headers.
    private func framed() throws -> Framing {
        func values(_ name: String) -> [String] { headers.filter { $0.name.lowercased() == name }.map(\.value) }
        let lengths = values("content-length")
        let codings = values("transfer-encoding")
        guard codings.isEmpty else {
            guard lengths.isEmpty else { throw Self.failure("The server's answer gives its length in two ways") }
            guard codings.count == 1, codings[0].lowercased() == "chunked" else {
                throw Self.failure("The server's answer has a transfer coding other than chunked")
            }
            return .chunkSize
        }
        guard let first = lengths.first else { return .untilEnd }
        guard lengths.allSatisfy({ $0 == first }), first.utf8.allSatisfy(Self.isDigit), let length = Int64(first) else {
            throw Self.failure("The Content-Length of the server's answer is not one number")
        }
        return .length(length)
    }

    private static func chunkSize(of line: Data) throws -> Int64 {
        let digits = line.prefix { isHexDigit($0) }
        let rest = line.dropFirst(digits.count).drop(while: isBlank)
        guard rest.isEmpty || rest.first == 59, let size = Int64(String(decoding: digits, as: UTF8.self), radix: 16) else {
            throw failure("The size of a chunk of the reply is not a number the app can read")
        }
        return size
    }

    /// Text in HTTP's own encoding, in which every byte is one character. Node's fetch and the page's Headers use it too.
    private static func latin1(_ bytes: some Sequence<UInt8>) -> String {
        String(String.UnicodeScalarView(bytes.map { Unicode.Scalar($0) }))
    }

    // MARK: Bytes

    static func isDigit(_ byte: UInt8) -> Bool { (48...57).contains(byte) }
    private static func isHexDigit(_ byte: UInt8) -> Bool { isDigit(byte) || (65...70).contains(byte & 0xDF) }
    private static func isBlank(_ byte: UInt8) -> Bool { byte == 32 || byte == 9 }
    static func isLetterOrDigit(_ byte: UInt8) -> Bool { isDigit(byte) || (65...90).contains(byte & 0xDF) }
    /// A byte of a method or a header's name.
    static func isToken(_ byte: UInt8) -> Bool { isLetterOrDigit(byte) || "!#$%&'*+-.^_`|~".utf8.contains(byte) }
    /// A byte of a header's value: no control character but the tab.
    static func isText(_ byte: UInt8) -> Bool { byte == 9 || (byte >= 32 && byte != 127) }
}
