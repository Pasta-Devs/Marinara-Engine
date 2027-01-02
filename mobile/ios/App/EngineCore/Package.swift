// swift-tools-version: 5.9
import PackageDescription

// The iPhone app's side of the Engine's core (#11270): the core's page in a web view of its own, the scheme it calls
// the app over, and the plugins that answer it. The app links it as a local package, so a new plugin is a new file here
// and no change to project.pbxproj. No file here imports UIKit: the code also builds for macOS, where
// mobile/scripts/ios-device-files.mjs --mac runs it without Xcode (Mac/main.swift) and `swift test` runs Tests/.
let package = Package(
    name: "EngineCore",
    platforms: [.iOS(.v16), .macOS(.v13)],
    products: [.library(name: "EngineCore", targets: ["EngineCore"])],
    targets: [.target(name: "EngineCore"), .testTarget(name: "EngineCoreTests", dependencies: ["EngineCore"])]
)
