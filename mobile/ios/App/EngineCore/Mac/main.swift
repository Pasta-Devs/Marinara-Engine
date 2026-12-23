import AppKit

// The core's page, its files and its HTTP on a Mac, without Xcode or a simulator, for the --mac form of
// mobile/scripts/ios-device-files.mjs and ios-http.mjs. They compile this file with Sources/EngineCore/ (swiftc, one
// module, DEBUG), start it with MARINARA_DRIVER_PORT and MARINARA_FOLDER (the folder that stands in for engine/), and
// drive it over the same requests as the app on the simulator. WebKit, the scheme handler and the plugins are the
// iPhone's; the window is a Mac's, off the screen. No part of the app: the package does not build it.
@MainActor
enum Host {
    static let settings = ProcessInfo.processInfo.environment
    static let window = NSWindow(
        contentRect: NSRect(x: -4000, y: -4000, width: 400, height: 800), styleMask: .borderless, backing: .buffered,
        defer: false)
    /// MARINARA_ANCHOR: the authority of the HTTP check's certificates, as DER. A Mac's keychain is not the check's to
    /// change. The app hands the plugin none.
    static let anchors = [settings["MARINARA_ANCHOR"]].compactMap { $0 }.map { file in
        SecCertificateCreateWithData(nil, FileManager.default.contents(atPath: file)! as CFData)!
    }
    static let driver = CoreDriver(
        files: DeviceFilesPlugin(folder: URL(fileURLWithPath: settings["MARINARA_FOLDER"]!)),
        http: HostHttpPlugin(anchors: anchors), own: nil,
        note: { print("[app] \($0)") },
        show: { window.contentView = $0.webView })
    static let server = DriverServer(port: settings["MARINARA_DRIVER_PORT"]!) { driver.answer($0, $1, $2, $3) }

    static func run() {
        setvbuf(stdout, nil, _IOLBF, 0)
        guard server != nil else { fatalError("No server on that port") }
        NSApplication.shared.setActivationPolicy(.accessory)
        window.orderBack(nil)
        NSApplication.shared.run()
    }
}

MainActor.assumeIsolated { Host.run() }
