import Foundation
import Network
import XCTest

/// MEASUREMENT ONLY (#11270, not for merge): a remote hand for mobile/relay-spike-ios/run.mjs, which drives the relay
/// spike from the runner. The driver launches the app itself (simctl) and asks this test, over HTTP on the runner, for
/// what only a UI test can do: tap the screen, press Home, lock and wake the device, and bring the app back. Runs only
/// when RELAY_HAND_URL is set (TEST_RUNNER_RELAY_HAND_URL for xcodebuild).
final class RelayHand: XCTestCase {
    private static func now() -> Double { Date().timeIntervalSince1970 * 1000 }

    private final class Received {
        var data = Data()
        var error: Error?
    }

    /// One HTTP/1.1 request to the runner's site, over a plain TCP connection as QCTestCase does (no URLSession, so
    /// App Transport Security has no say). A body makes it a POST.
    private func exchange(_ url: String, _ body: [String: Any]?, timeout: TimeInterval) -> [String: Any]? {
        guard let address = URLComponents(string: url), let port = address.port.flatMap({ NWEndpoint.Port(rawValue: UInt16($0)) })
        else { return nil }
        let payload = body.flatMap { try? JSONSerialization.data(withJSONObject: $0) } ?? Data()
        let head = "\(body == nil ? "GET" : "POST") \(address.path) HTTP/1.1\r\nHost: 127.0.0.1:\(port.rawValue)\r\n"
            + "Content-Type: application/json\r\nContent-Length: \(payload.count)\r\nConnection: close\r\n\r\n"
        let connection = NWConnection(host: "127.0.0.1", port: port, using: .tcp)
        let received = Received()
        let done = DispatchSemaphore(value: 0)
        func read() {
            connection.receive(minimumIncompleteLength: 1, maximumLength: 1 << 20) { data, _, complete, error in
                if let data { received.data.append(data) }
                if let error {
                    received.error = error
                    done.signal()
                } else if complete {
                    done.signal()
                } else {
                    read()
                }
            }
        }
        connection.stateUpdateHandler = { state in
            switch state {
            case .ready:
                connection.send(content: Data(head.utf8) + payload, completion: .contentProcessed { error in
                    if let error {
                        received.error = error
                        done.signal()
                    } else {
                        read()
                    }
                })
            case let .waiting(error), let .failed(error):
                received.error = error
                done.signal()
            default:
                break
            }
        }
        connection.start(queue: DispatchQueue(label: "relay-hand"))
        let waited = done.wait(timeout: .now() + timeout + 5)
        connection.cancel()
        guard waited == .success, received.error == nil,
              let end = received.data.range(of: Data("\r\n\r\n".utf8))
        else { return nil }
        return (try? JSONSerialization.jsonObject(with: received.data[end.upperBound...])) as? [String: Any]
    }

    private func press(_ name: String) -> Bool {
        let selector = NSSelectorFromString(name)
        guard XCUIDevice.shared.responds(to: selector) else { return false }
        XCUIDevice.shared.perform(selector)
        return true
    }

    func testHand() throws {
        guard let base = ProcessInfo.processInfo.environment["RELAY_HAND_URL"], !base.isEmpty else {
            throw XCTSkip("RELAY_HAND_URL is not set")
        }
        _ = exchange(base + "/hand/done", ["ready": true, "at": Self.now()], timeout: 10)
        let end = Date().addingTimeInterval(5 * 3600)
        while Date() < end {
            guard let command = exchange(base + "/hand/next", nil, timeout: 40) else {
                Thread.sleep(forTimeInterval: 1)
                continue
            }
            let what = command["do"] as? String ?? "none"
            if what == "none" { continue }
            // A new handle for each command: the driver relaunches the app with simctl between cases, and a handle made
            // at the test's start then names a process that is gone ("Application ... is not running" on the first
            // run's first tap, which ended the test).
            let app = XCUIApplication(bundleIdentifier: "net.marinaraengine.app")
            var result: [String: Any] = ["seq": command["seq"] ?? 0, "do": what, "startedAt": Self.now()]
            switch what {
            case "stop":
                _ = exchange(base + "/hand/done", result, timeout: 10)
                return
            case "tap":
                let count = command["n"] as? Int ?? 1
                let gap = command["gapMs"] as? Double ?? 500
                let x = command["x"] as? Double ?? 0.5
                let y = command["y"] as? Double ?? 0.55
                var times: [Double] = []
                if app.state != .runningForeground {
                    result["activated"] = true
                    app.activate()
                }
                for index in 0..<count {
                    if index > 0 { Thread.sleep(forTimeInterval: gap / 1000) }
                    times.append(Self.now())
                    app.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)).tap()
                }
                result["tappedAt"] = times
            case "home":
                XCUIDevice.shared.press(.home)
            case "activate":
                app.activate()
                result["state"] = app.wait(for: .runningForeground, timeout: 30) ? "foreground" : "\(app.state.rawValue)"
            case "lock":
                result["pressed"] = press("pressLockButton")
            case "unlock":
                result["pressed"] = press("pressLockButton")
                Thread.sleep(forTimeInterval: 1.5)
                XCUIDevice.shared.press(.home)
                Thread.sleep(forTimeInterval: 1.5)
                app.activate()
                result["state"] = app.wait(for: .runningForeground, timeout: 30) ? "foreground" : "\(app.state.rawValue)"
            case "state":
                result["state"] = app.state.rawValue
            default:
                result["error"] = "unknown command"
            }
            result["endedAt"] = Self.now()
            _ = exchange(base + "/hand/done", result, timeout: 10)
        }
    }
}
