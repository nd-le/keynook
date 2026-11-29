import Cocoa

/// Sleek, non-intrusive floating pill HUD that appears near the bottom of the screen
/// whenever a non-base layer is active.
final class LayerHUD {
    private var panel: NSPanel?
    private var dotView: NSView?
    private var titleLabel: NSTextField?
    private var enabled: Bool = true

    func setEnabled(_ isEnabled: Bool) {
        DispatchQueue.main.async {
            self.enabled = isEnabled
            if !isEnabled {
                self.panel?.orderOut(nil)
            }
        }
    }

    func update(layerName: String, layerColorHex: String, isBaseLayer: Bool) {
        DispatchQueue.main.async {
            guard self.enabled else {
                self.panel?.orderOut(nil)
                return
            }

            if isBaseLayer {
                self.hide()
                return
            }

            self.ensurePanel()
            guard let panel = self.panel, let label = self.titleLabel, let dot = self.dotView else { return }

            label.stringValue = layerName.uppercased()
            let color = Self.color(fromHex: layerColorHex) ?? NSColor.systemCyan
            dot.layer?.backgroundColor = color.cgColor
            panel.contentView?.layer?.borderColor = color.withAlphaComponent(0.55).cgColor

            label.sizeToFit()
            let pillWidth = max(120, label.frame.width + 52)
            let pillHeight: CGFloat = 34

            if let screen = NSScreen.main {
                let frame = screen.visibleFrame
                let x = frame.midX - pillWidth / 2
                let y = frame.minY + 34
                panel.setFrame(NSRect(x: x, y: y, width: pillWidth, height: pillHeight), display: true)
            }

            dot.frame = NSRect(x: 14, y: (pillHeight - 10) / 2, width: 10, height: 10)
            label.frame = NSRect(x: 32, y: (pillHeight - label.frame.height) / 2 - 0.5, width: label.frame.width + 8, height: label.frame.height)

            panel.alphaValue = 0.96
            panel.orderFrontRegardless()
        }
    }

    private func hide() {
        NSAnimationContext.runAnimationGroup { ctx in
            ctx.duration = 0.14
            self.panel?.animator().alphaValue = 0
        } completionHandler: {
            if self.panel?.alphaValue == 0 {
                self.panel?.orderOut(nil)
            }
        }
    }

    private func ensurePanel() {
        guard panel == nil else { return }

        let p = NSPanel(
            contentRect: NSRect(x: 0, y: 0, width: 140, height: 34),
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )
        p.isFloatingPanel = true
        p.level = .statusBar
        p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
        p.backgroundColor = .clear
        p.isOpaque = false
        p.hasShadow = true
        p.ignoresMouseEvents = true

        let container = NSView(frame: p.contentView!.bounds)
        container.autoresizingMask = [.width, .height]
        container.wantsLayer = true
        container.layer?.backgroundColor = NSColor(calibratedWhite: 0.08, alpha: 0.88).cgColor
        container.layer?.cornerRadius = 17
        container.layer?.borderWidth = 1.25
        container.layer?.borderColor = NSColor.systemCyan.withAlphaComponent(0.5).cgColor

        let dot = NSView(frame: NSRect(x: 14, y: 12, width: 10, height: 10))
        dot.wantsLayer = true
        dot.layer?.cornerRadius = 5
        dot.layer?.backgroundColor = NSColor.systemCyan.cgColor
        container.addSubview(dot)

        let label = NSTextField(labelWithString: "LAYER")
        label.font = NSFont.systemFont(ofSize: 12, weight: .bold)
        label.textColor = NSColor(calibratedWhite: 0.96, alpha: 1.0)
        label.alignment = .left
        container.addSubview(label)

        p.contentView = container
        self.panel = p
        self.dotView = dot
        self.titleLabel = label
    }

    private static func color(fromHex hex: String) -> NSColor? {
        var cleaned = hex.trimmingCharacters(in: .whitespacesAndNewlines)
        if cleaned.hasPrefix("#") { cleaned.removeFirst() }
        guard cleaned.count == 6, let value = UInt32(cleaned, radix: 16) else { return nil }
        let r = CGFloat((value >> 16) & 0xFF) / 255.0
        let g = CGFloat((value >> 8) & 0xFF) / 255.0
        let b = CGFloat(value & 0xFF) / 255.0
        return NSColor(calibratedRed: r, green: g, blue: b, alpha: 1.0)
    }
}
