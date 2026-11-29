// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "KeynookEngine",
    platforms: [
        .macOS(.v13)
    ],
    products: [
        .executable(name: "KeynookEngine", targets: ["KeynookEngine"])
    ],
    targets: [
        .executableTarget(
            name: "KeynookEngine",
            path: "Sources/KeynookEngine",
            swiftSettings: [
                .swiftLanguageMode(.v5)
            ],
            linkerSettings: [
                .linkedFramework("Cocoa"),
                .linkedFramework("WebKit"),
                .linkedFramework("CoreGraphics"),
                .linkedFramework("ApplicationServices"),
                .linkedFramework("IOKit")
            ]
        )
    ]
)
