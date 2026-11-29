import Cocoa
import Foundation

final class KeynookAppDelegate: NSObject, NSApplicationDelegate {
    private let port: UInt16 = 4747
    private var statusItem: NSStatusItem?
    private var toggleMenuItem: NSMenuItem?
    private var layerMenuItem: NSMenuItem?
    private var permMenuItem: NSMenuItem?
    private var inputMonMenuItem: NSMenuItem?
    private var launchAtLoginItem: NSMenuItem?

    private var deviceMonitor: DeviceMonitor!
    private var trackpadMonitor: TrackpadMonitor!
    private var mouseController: MouseController!
    private var layerHud: LayerHUD!
    private var engine: KeymapEngine!
    private var tapManager: EventTapManager!
    private var windowController: NativeWindowController!
    private var permissionPollTimer: Timer?

    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = ConfigStore.load()
        deviceMonitor = DeviceMonitor()
        trackpadMonitor = TrackpadMonitor()
        mouseController = MouseController()
        layerHud = LayerHUD()
        engine = KeymapEngine(config: config, mouseController: mouseController, layerHud: layerHud)
        tapManager = EventTapManager(engine: engine, deviceMonitor: deviceMonitor, trackpadMonitor: trackpadMonitor)

        // Resolve bundled UI assets inside Keynook.app/Contents/Resources/ui
        let staticRoot = resolveStaticRoot()
        windowController = NativeWindowController(staticRoot: staticRoot)

        setupMainMenu()
        setupMenuBar()
        wireCallbacks()

        deviceMonitor.start()
        _ = tapManager.start()
        trackpadMonitor.update(settings: config.settings.trackpad, engineEnabled: engine.enabled)

        // Poll every 1.5s if Accessibility permission isn't granted yet so it auto-activates the moment user flips the switch!
        permissionPollTimer = Timer.scheduledTimer(withTimeInterval: 1.5, repeats: true) { [weak self] _ in
            guard let self else { return }
            if !self.tapManager.isTapActive && EventTapManager.isAccessibilityGranted() {
                _ = self.tapManager.start()
                self.updateMenuBarUI()
                self.windowController.pushTelemetry(TelemetryEvent(
                    kind: "status",
                    enabled: self.engine.enabled,
                    timestamp: Date().timeIntervalSince1970
                ))
            }
        }

        updateMenuBarUI()

        // Open configurator automatically when launched interactively from Finder/Spotlight
        // (Launch-at-Login passes --background so boot stays quiet in the menu bar)
        if !CommandLine.arguments.contains("--background") {
            openConfigurator()
        }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        openConfigurator()
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        cleanup()
    }

    func cleanup() {
        permissionPollTimer?.invalidate()
        trackpadMonitor?.stop()
        engine?.releaseAllActiveState()
        tapManager?.stop()
        deviceMonitor?.stop()
    }

    private func resolveStaticRoot() -> URL? {
        let fm = FileManager.default
        if let idx = CommandLine.arguments.firstIndex(of: "--ui-dir"),
           CommandLine.arguments.indices.contains(idx + 1) {
            let url = URL(fileURLWithPath: CommandLine.arguments[idx + 1])
            if fm.fileExists(atPath: url.appendingPathComponent("index.html").path) {
                return url
            }
        }

        // Check next to executable or inside app bundle Resources/ui
        if let resURL = Bundle.main.resourceURL?.appendingPathComponent("ui"),
           fm.fileExists(atPath: resURL.appendingPathComponent("index.html").path) {
            return resURL
        }

        let candidates = [
            URL(fileURLWithPath: fm.currentDirectoryPath).appendingPathComponent("ui/dist"),
            URL(fileURLWithPath: fm.currentDirectoryPath).appendingPathComponent("../ui/dist"),
            URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent().appendingPathComponent("../../../ui/dist")
        ]
        for c in candidates {
            let std = c.standardizedFileURL
            if fm.fileExists(atPath: std.appendingPathComponent("index.html").path) {
                return std
            }
        }
        return nil
    }

    // MARK: - Callbacks & In-Process Native UI Wiring

    private func setupMainMenu() {
        let mainMenu = NSMenu()

        let appMenuItem = NSMenuItem()
        let appMenu = NSMenu(title: "Keynook")
        appMenu.addItem(withTitle: "Quit Keynook", action: #selector(quitApp), keyEquivalent: "q")
        appMenuItem.submenu = appMenu
        mainMenu.addItem(appMenuItem)

        let editMenuItem = NSMenuItem()
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editMenuItem.submenu = editMenu
        mainMenu.addItem(editMenuItem)

        let windowMenuItem = NSMenuItem()
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(withTitle: "Close Window", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenuItem.submenu = windowMenu
        mainMenu.addItem(windowMenuItem)

        NSApp.mainMenu = mainMenu
    }

    private func wireCallbacks() {
        engine.onTelemetry = { [weak self] ev in
            self?.windowController.pushTelemetry(ev)
        }

        engine.onEnabledChanged = { [weak self] isEnabled in
            guard let self else { return }
            self.tapManager.applyCapsLockHidMappingIfNeeded()
            self.trackpadMonitor.update(settings: self.engine.config.settings.trackpad, engineEnabled: isEnabled)
            self.updateMenuBarUI()
        }

        trackpadMonitor.shouldEmitTelemetry = { [weak self] in
            self?.windowController.isWindowFocused ?? false
        }

        trackpadMonitor.onZoneLayerChanged = { [weak self] _, layerId in
            self?.engine.setExternalMomentaryLayer(ownerKey: "trackpad:thumb", layerId: layerId)
        }

        trackpadMonitor.onTouchTelemetry = { [weak self] ev in
            self?.windowController.pushTelemetry(ev)
        }

        engine.onActiveLayerChanged = { [weak self] _, _ in
            self?.updateMenuBarUI()
        }

        windowController.onGetStatus = { [weak self] in
            self?.buildStatus() ?? EngineStatus(
                enabled: false,
                accessibilityGranted: false,
                eventTapActive: false,
                activeLayerId: "main",
                activeLayerName: "Main",
                activeLayerColor: "#42a5f5",
                activeLayerStack: ["main"],
                keyboards: [],
                builtInKeyboardOnly: true,
                configName: "my layout",
                port: 0
            )
        }

        windowController.onGetConfig = { [weak self] in
            self?.engine.config ?? ConfigStore.defaultStarterConfig()
        }

        windowController.onSaveConfig = { [weak self] data in
            guard let self else {
                return .failure(NSError(domain: "Keynook", code: 1, userInfo: [NSLocalizedDescriptionKey: "Engine unavailable"]))
            }
            do {
                let newConfig = try JSONDecoder().decode(KeymapConfig.self, from: data)
                ConfigStore.save(newConfig)
                self.engine.updateConfig(newConfig)
                self.tapManager.applyCapsLockHidMappingIfNeeded()
                self.trackpadMonitor.update(settings: newConfig.settings.trackpad, engineEnabled: self.engine.enabled)
                self.updateMenuBarUI()
                return .success(self.buildStatus())
            } catch {
                return .failure(error)
            }
        }

        windowController.onToggleEngine = { [weak self] desired in
            guard let self else { return self!.buildStatus() }
            let next = desired ?? !self.engine.enabled
            self.engine.setEnabled(next)
            return self.buildStatus()
        }

        windowController.onRequestAccessibility = { [weak self] in
            guard let self else { return self!.buildStatus() }
            let granted = EventTapManager.requestAccessibilityPermission()
            if granted && !self.tapManager.isTapActive {
                _ = self.tapManager.start()
            }
            self.updateMenuBarUI()
            return self.buildStatus()
        }
    }

    private func buildStatus() -> EngineStatus {
        let activeLayer = engine.currentActiveLayer()
        return EngineStatus(
            enabled: engine.enabled,
            accessibilityGranted: EventTapManager.isAccessibilityGranted(),
            eventTapActive: tapManager.isTapActive,
            activeLayerId: activeLayer.id,
            activeLayerName: activeLayer.name,
            activeLayerColor: activeLayer.color,
            activeLayerStack: engine.activeLayerStack(),
            keyboards: deviceMonitor.connectedKeyboards(),
            builtInKeyboardOnly: engine.config.settings.builtInKeyboardOnly,
            configName: engine.config.name,
            port: Int(port)
        )
    }

    // MARK: - macOS Menu Bar UI

    private func setupMenuBar() {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        item.autosaveName = "KeynookStatusItem"
        item.isVisible = true
        self.statusItem = item

        let menu = NSMenu()

        let layerItem = NSMenuItem(title: "Layer: Base", action: nil, keyEquivalent: "")
        layerItem.isEnabled = false
        menu.addItem(layerItem)
        self.layerMenuItem = layerItem

        let permItem = NSMenuItem(title: "Grant Accessibility Permission...", action: #selector(requestAccessibilityClicked), keyEquivalent: "")
        permItem.target = self
        menu.addItem(permItem)
        self.permMenuItem = permItem

        let inputMonItem = NSMenuItem(title: "Grant Input Monitoring...", action: #selector(requestInputMonitoringClicked), keyEquivalent: "")
        inputMonItem.target = self
        menu.addItem(inputMonItem)
        self.inputMonMenuItem = inputMonItem

        menu.addItem(NSMenuItem.separator())

        let openItem = NSMenuItem(title: "Open Keynook Configurator", action: #selector(openConfigurator), keyEquivalent: "o")
        openItem.target = self
        menu.addItem(openItem)

        let toggleItem = NSMenuItem(title: "Pause Remapping", action: #selector(toggleRemapping), keyEquivalent: "p")
        toggleItem.target = self
        menu.addItem(toggleItem)
        self.toggleMenuItem = toggleItem

        let loginItem = NSMenuItem(title: "Launch at Login", action: #selector(toggleLaunchAtLogin), keyEquivalent: "")
        loginItem.target = self
        loginItem.state = isLaunchAtLoginEnabled() ? .on : .off
        menu.addItem(loginItem)
        self.launchAtLoginItem = loginItem

        menu.addItem(NSMenuItem.separator())

        let panicHint = NSMenuItem(title: "Panic Pause: LShift + RShift + Esc", action: nil, keyEquivalent: "")
        panicHint.isEnabled = false
        menu.addItem(panicHint)

        let quitItem = NSMenuItem(title: "Quit Keynook", action: #selector(quitApp), keyEquivalent: "q")
        quitItem.target = self
        menu.addItem(quitItem)

        item.menu = menu
    }

    private func updateMenuBarUI() {
        DispatchQueue.main.async {
            let active = self.engine.currentActiveLayer()
            let layerIndex = self.engine.config.layers.firstIndex(where: { $0.id == active.id }) ?? 0
            let granted = EventTapManager.isAccessibilityGranted()
            let inputMonGranted = CGPreflightListenEventAccess()
            let running = self.engine.enabled && self.tapManager.isTapActive

            if let button = self.statusItem?.button {
                let symbolName = (!granted || !inputMonGranted) ? "keyboard.badge.exclamationmark" : "keyboard"
                if let img = NSImage(systemSymbolName: symbolName, accessibilityDescription: "Keynook") {
                    img.isTemplate = true
                    button.image = img
                    button.imagePosition = .imageLeading
                }
                if !granted || !inputMonGranted {
                    button.title = " !"
                } else if !self.engine.enabled {
                    button.title = " OFF"
                } else if layerIndex == 0 {
                    button.title = ""
                } else {
                    button.title = " \(layerIndex)"
                }
            }

            self.layerMenuItem?.title = "Layer \(layerIndex): \(active.name) (\(running ? "Active" : "Paused"))"
            self.toggleMenuItem?.title = self.engine.enabled ? "Pause Remapping" : "Resume Remapping"
            self.permMenuItem?.isHidden = granted
            self.inputMonMenuItem?.isHidden = inputMonGranted
            self.launchAtLoginItem?.state = self.isLaunchAtLoginEnabled() ? .on : .off
        }
    }

    @objc private func openConfigurator() {
        windowController.showWindow()
    }

    @objc private func toggleRemapping() {
        engine.setEnabled(!engine.enabled)
    }

    @objc private func requestAccessibilityClicked() {
        _ = EventTapManager.requestAccessibilityPermission()
        if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility") {
            NSWorkspace.shared.open(url)
        }
    }

    @objc private func requestInputMonitoringClicked() {
        CGRequestListenEventAccess()
        if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent") {
            NSWorkspace.shared.open(url)
        }
    }

    private var launchAgentURL: URL {
        FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/LaunchAgents/com.keynook.app.plist")
    }

    private func isLaunchAtLoginEnabled() -> Bool {
        FileManager.default.fileExists(atPath: launchAgentURL.path)
    }

    @objc private func toggleLaunchAtLogin() {
        let fm = FileManager.default
        if isLaunchAtLoginEnabled() {
            try? fm.removeItem(at: launchAgentURL)
        } else {
            let dir = launchAgentURL.deletingLastPathComponent()
            try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
            let appPath = FileManager.default.fileExists(atPath: "/Applications/Keynook.app")
                ? "/Applications/Keynook.app"
                : Bundle.main.bundlePath
            let plist: [String: Any] = [
                "Label": "com.keynook.app",
                "ProgramArguments": ["/usr/bin/open", "-a", appPath, "--args", "--background"],
                "RunAtLoad": true,
                "KeepAlive": false
            ]
            if let data = try? PropertyListSerialization.data(fromPropertyList: plist, format: .xml, options: 0) {
                try? data.write(to: launchAgentURL, options: .atomic)
            }
        }
        updateMenuBarUI()
    }

    @objc private func quitApp() {
        cleanup()
        NSApp.terminate(nil)
    }
}

// MARK: - Entry Point

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let delegate = KeynookAppDelegate()
app.delegate = delegate

// Handle Ctrl+C / SIGTERM cleanly so hidutil Caps Lock mapping is always restored!
let sigIntSource = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
signal(SIGINT, SIG_IGN)
sigIntSource.setEventHandler {
    delegate.cleanup()
    exit(0)
}
sigIntSource.resume()

let sigTermSource = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
signal(SIGTERM, SIG_IGN)
sigTermSource.setEventHandler {
    delegate.cleanup()
    exit(0)
}
sigTermSource.resume()

app.run()
