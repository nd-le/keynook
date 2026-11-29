import Cocoa
import WebKit

/// Native macOS window hosting the Keynook Configurator UI inside Apple's built-in WKWebView.
/// Serves all static assets and `/api/*` calls 100% in-process via `keynook://app/` —
/// zero localhost server, zero open ports, zero browser tabs.
final class NativeWindowController: NSObject, NSWindowDelegate, WKURLSchemeHandler, WKScriptMessageHandler {
    private var window: NSWindow?
    private var webView: WKWebView?
    private let staticRoot: URL?
    private let encoder = JSONEncoder()
    private var isLoaded = false
    private let focusLock = NSLock()
    private var _isFocused = false

    var isWindowFocused: Bool {
        focusLock.lock()
        defer { focusLock.unlock() }
        return _isFocused
    }

    private func setFocused(_ value: Bool) {
        focusLock.lock()
        _isFocused = value
        focusLock.unlock()
    }

    // Direct in-process API handlers (replaces HTTPServer)
    var onGetStatus: (() -> EngineStatus)?
    var onGetConfig: (() -> KeymapConfig)?
    var onSaveConfig: ((Data) -> Result<EngineStatus, Error>)?
    var onToggleEngine: ((Bool?) -> EngineStatus)?
    var onRequestAccessibility: (() -> EngineStatus)?

    init(staticRoot: URL?) {
        self.staticRoot = staticRoot
        super.init()
    }

    func showWindow() {
        DispatchQueue.main.async {
            if self.window == nil {
                self.createWindow()
            }
            guard let win = self.window else { return }
            NSApp.setActivationPolicy(.regular)
            win.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
            if !self.isLoaded {
                self.isLoaded = true
                if let url = URL(string: "keynook://app/") {
                    self.webView?.load(URLRequest(url: url))
                }
            }
        }
    }

    func pushTelemetry(_ event: TelemetryEvent) {
        // Zero background overhead: skip ALL telemetry encoding & WebKit IPC unless the
        // Keynook configurator window is actually visible, unminimized, and focused.
        guard let webView = self.webView,
              let win = self.window,
              win.isVisible,
              !win.isMiniaturized,
              win.isKeyWindow else { return }
        guard let data = try? encoder.encode(event),
              let json = String(data: data, encoding: .utf8) else { return }
        DispatchQueue.main.async {
            webView.evaluateJavaScript("window.__keynookEvent && window.__keynookEvent(\(json));", completionHandler: nil)
        }
    }

    private func createWindow() {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(self, forURLScheme: "keynook")
        config.userContentController.add(self, name: "downloadFile")
        config.userContentController.add(self, name: "themeChanged")

        // Allow localStorage & standard WebKit features on our custom scheme
        let prefs = WKWebpagePreferences()
        prefs.allowsContentJavaScript = true
        config.defaultWebpagePreferences = prefs

        let frame = NSRect(x: 0, y: 0, width: 1280, height: 820)
        let wv = WKWebView(frame: frame, configuration: config)
        wv.setValue(false, forKey: "drawsBackground")
        self.webView = wv

        let win = NSWindow(
            contentRect: frame,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        win.title = "Keynook"
        win.minSize = NSSize(width: 960, height: 640)
        win.center()
        win.isReleasedWhenClosed = false
        win.delegate = self
        win.contentView = wv
        win.backgroundColor = NSColor(calibratedRed: 0.071, green: 0.078, blue: 0.090, alpha: 1.0)
        win.appearance = NSAppearance(named: .darkAqua)
        self.window = win
    }

    // Closing the window hides the UI & returns to menu-bar-only mode while keeping the remapper live!
    func windowWillClose(_ notification: Notification) {
        setFocused(false)
        NSApp.setActivationPolicy(.accessory)
    }

    func windowDidBecomeKey(_ notification: Notification) {
        setFocused(true)
    }

    func windowDidResignKey(_ notification: Notification) {
        setFocused(false)
    }

    func windowDidMiniaturize(_ notification: Notification) {
        setFocused(false)
    }

    // MARK: - WKScriptMessageHandler (Native File Export & Theme Sync)

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "downloadFile",
           let body = message.body as? [String: Any],
           let filename = body["filename"] as? String,
           let content = body["content"] as? String {
            let panel = NSSavePanel()
            panel.nameFieldStringValue = filename
            panel.canCreateDirectories = true
            let completion: (NSApplication.ModalResponse) -> Void = { response in
                if response == .OK, let url = panel.url {
                    try? content.write(to: url, atomically: true, encoding: .utf8)
                }
            }
            if let win = self.window {
                panel.beginSheetModal(for: win, completionHandler: completion)
            } else {
                completion(panel.runModal())
            }
        } else if message.name == "themeChanged", let theme = message.body as? String {
            if theme == "light" {
                window?.appearance = NSAppearance(named: .aqua)
                window?.backgroundColor = NSColor(calibratedRed: 0.953, green: 0.957, blue: 0.965, alpha: 1.0)
            } else {
                window?.appearance = NSAppearance(named: .darkAqua)
                window?.backgroundColor = NSColor(calibratedRed: 0.071, green: 0.078, blue: 0.090, alpha: 1.0)
            }
        }
    }

    // MARK: - WKURLSchemeHandler (In-Process Static UI + /api/* Router)

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            finish(task: urlSchemeTask, status: 400, contentType: "text/plain", body: Data("Bad URL".utf8))
            return
        }

        let method = (urlSchemeTask.request.httpMethod ?? "GET").uppercased()
        let path = url.path.isEmpty ? "/" : url.path
        let body = urlSchemeTask.request.httpBody ?? Data()

        if path.hasPrefix("/api/") {
            handleAPI(task: urlSchemeTask, method: method, path: path, body: body)
        } else {
            handleStatic(task: urlSchemeTask, path: path)
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        // All requests complete synchronously in-process
    }

    private func handleAPI(task: WKURLSchemeTask, method: String, path: String, body: Data) {
        switch (method, path) {
        case ("GET", "/api/status"):
            if let status = onGetStatus?(), let data = try? encoder.encode(status) {
                finish(task: task, status: 200, contentType: "application/json", body: data)
            } else {
                finish(task: task, status: 500, contentType: "application/json", body: Data("{\"error\":\"unavailable\"}".utf8))
            }

        case ("GET", "/api/config"):
            if let cfg = onGetConfig?(), let data = try? encoder.encode(cfg) {
                finish(task: task, status: 200, contentType: "application/json", body: data)
            } else {
                finish(task: task, status: 500, contentType: "application/json", body: Data("{\"error\":\"unavailable\"}".utf8))
            }

        case ("POST", "/api/config"):
            if let res = onSaveConfig?(body) {
                switch res {
                case .success(let status):
                    let data = (try? encoder.encode(status)) ?? Data("{}".utf8)
                    finish(task: task, status: 200, contentType: "application/json", body: data)
                case .failure(let err):
                    let msg = "{\"error\":\(jsonEscaped(err.localizedDescription))}"
                    finish(task: task, status: 400, contentType: "application/json", body: Data(msg.utf8))
                }
            } else {
                finish(task: task, status: 500, contentType: "application/json", body: Data("{\"error\":\"no handler\"}".utf8))
            }

        case ("POST", "/api/engine/toggle"):
            var desired: Bool? = nil
            if let obj = try? JSONSerialization.jsonObject(with: body) as? [String: Any],
               let en = obj["enabled"] as? Bool {
                desired = en
            }
            if let status = onToggleEngine?(desired), let data = try? encoder.encode(status) {
                finish(task: task, status: 200, contentType: "application/json", body: data)
            } else {
                finish(task: task, status: 500, contentType: "application/json", body: Data("{\"error\":\"unavailable\"}".utf8))
            }

        case ("POST", "/api/permissions/request"):
            if let status = onRequestAccessibility?(), let data = try? encoder.encode(status) {
                finish(task: task, status: 200, contentType: "application/json", body: data)
            } else {
                finish(task: task, status: 500, contentType: "application/json", body: Data("{\"error\":\"unavailable\"}".utf8))
            }

        default:
            finish(task: task, status: 404, contentType: "application/json", body: Data("{\"error\":\"not found\"}".utf8))
        }
    }

    private func handleStatic(task: WKURLSchemeTask, path: String) {
        guard let root = staticRoot else {
            finish(task: task, status: 500, contentType: "text/plain", body: Data("UI assets missing".utf8))
            return
        }

        let cleanRel = path == "/" ? "index.html" : String(path.dropFirst())
        var fileURL = root.appendingPathComponent(cleanRel).standardizedFileURL
        if !fileURL.path.hasPrefix(root.standardizedFileURL.path) {
            finish(task: task, status: 403, contentType: "text/plain", body: Data("Forbidden".utf8))
            return
        }

        let fm = FileManager.default
        if !fm.fileExists(atPath: fileURL.path) {
            fileURL = root.appendingPathComponent("index.html")
        }

        guard let data = try? Data(contentsOf: fileURL) else {
            finish(task: task, status: 404, contentType: "text/plain", body: Data("Not found".utf8))
            return
        }
        finish(task: task, status: 200, contentType: mimeType(for: fileURL.pathExtension), body: data)
    }

    private func finish(task: WKURLSchemeTask, status: Int, contentType: String, body: Data) {
        let url = task.request.url ?? URL(string: "keynook://app/")!
        let headers: [String: String] = [
            "Content-Type": contentType,
            "Content-Length": "\(body.count)",
            "Cache-Control": "no-store"
        ]
        if let resp = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers) {
            task.didReceive(resp)
            task.didReceive(body)
            task.didFinish()
        }
    }

    private func mimeType(for ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "ico": return "image/x-icon"
        case "woff2": return "font/woff2"
        default: return "application/octet-stream"
        }
    }

    private func jsonEscaped(_ str: String) -> String {
        if let d = try? JSONSerialization.data(withJSONObject: [str]),
           let s = String(data: d, encoding: .utf8), s.count >= 2 {
            return String(s.dropFirst().dropLast())
        }
        return "\"\(str)\""
    }
}
