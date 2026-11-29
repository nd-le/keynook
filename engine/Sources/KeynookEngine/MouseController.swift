import Foundation
import CoreGraphics
import AppKit

/// High-precision 120Hz virtual mouse controller supporting smooth acceleration,
/// diagonal movement, drag-while-holding-click, precision/warp modifiers, and pixel scrolling.
final class MouseController {
    static let selfEventTag: Int64 = 0x4D4F5258 // "MORX"

    private let queue = DispatchQueue(label: "com.keynook.mouse", qos: .userInteractive)
    private let eventSource = CGEventSource(stateID: .privateState)
    private var timer: DispatchSourceTimer?

    private var moveUp = false
    private var moveDown = false
    private var moveLeft = false
    private var moveRight = false

    private var scrollUp = false
    private var scrollDown = false
    private var scrollLeft = false
    private var scrollRight = false

    private var slowHeld = false
    private var fastHeld = false

    private var leftButtonDown = false
    private var rightButtonDown = false
    private var middleButtonDown = false

    private var moveStartTime: CFAbsoluteTime = 0
    private var scrollStartTime: CFAbsoluteTime = 0
    private var subPixelX: Double = 0
    private var subPixelY: Double = 0
    private var scrollAccX: Double = 0
    private var scrollAccY: Double = 0

    private var settings = MouseSettings(
        baseSpeed: 280,
        maxSpeed: 1350,
        accelTimeMs: 320,
        scrollSpeed: 420,
        slowMultiplier: 0.28,
        fastMultiplier: 2.1
    )

    private var lastClickTime: CFAbsoluteTime = 0
    private var clickCount: Int64 = 1
    private var lastClickPos: CGPoint = .zero

    func updateSettings(_ newSettings: MouseSettings) {
        queue.async {
            self.settings = newSettings
        }
    }

    func handleAction(_ kind: MouseActionKind, pressed: Bool, activeModFlags: CGEventFlags) {
        queue.async {
            switch kind {
            case .moveUp:
                self.setDirection(\.moveUp, pressed)
            case .moveDown:
                self.setDirection(\.moveDown, pressed)
            case .moveLeft:
                self.setDirection(\.moveLeft, pressed)
            case .moveRight:
                self.setDirection(\.moveRight, pressed)
            case .scrollUp:
                self.setScrollDirection(\.scrollUp, pressed)
            case .scrollDown:
                self.setScrollDirection(\.scrollDown, pressed)
            case .scrollLeft:
                self.setScrollDirection(\.scrollLeft, pressed)
            case .scrollRight:
                self.setScrollDirection(\.scrollRight, pressed)
            case .speedSlow:
                self.slowHeld = pressed
            case .speedFast:
                self.fastHeld = pressed
            case .leftClick:
                self.handleButton(button: .left, pressed: pressed, flags: activeModFlags)
            case .rightClick:
                self.handleButton(button: .right, pressed: pressed, flags: activeModFlags)
            case .middleClick:
                self.handleButton(button: .center, pressed: pressed, flags: activeModFlags)
            }
        }
    }

    func releaseAll() {
        queue.async {
            let flags: CGEventFlags = []
            if self.leftButtonDown {
                self.handleButton(button: .left, pressed: false, flags: flags)
            }
            if self.rightButtonDown {
                self.handleButton(button: .right, pressed: false, flags: flags)
            }
            if self.middleButtonDown {
                self.handleButton(button: .center, pressed: false, flags: flags)
            }
            self.moveUp = false
            self.moveDown = false
            self.moveLeft = false
            self.moveRight = false
            self.scrollUp = false
            self.scrollDown = false
            self.scrollLeft = false
            self.scrollRight = false
            self.slowHeld = false
            self.fastHeld = false
            self.stopTimer()
        }
    }

    private func setDirection(_ keyPath: ReferenceWritableKeyPath<MouseController, Bool>, _ pressed: Bool) {
        let wasMoving = moveUp || moveDown || moveLeft || moveRight
        self[keyPath: keyPath] = pressed
        let isMoving = moveUp || moveDown || moveLeft || moveRight
        if isMoving && !wasMoving {
            moveStartTime = CFAbsoluteTimeGetCurrent()
            subPixelX = 0
            subPixelY = 0
            // QMK immediate initial step on press (MOUSEKEY_MOVE_DELTA = 8, scaled for Retina points)
            var dx: Double = 0
            var dy: Double = 0
            if moveLeft { dx -= 1 }
            if moveRight { dx += 1 }
            if moveUp { dy -= 1 }
            if moveDown { dy += 1 }
            if dx != 0 || dy != 0 {
                let step = slowHeld ? 2.0 : 6.0
                moveCursor(dx: dx * step, dy: dy * step)
            }
        }
        updateTimerState()
    }

    private func setScrollDirection(_ keyPath: ReferenceWritableKeyPath<MouseController, Bool>, _ pressed: Bool) {
        let wasScrolling = scrollUp || scrollDown || scrollLeft || scrollRight
        self[keyPath: keyPath] = pressed
        let isScrolling = scrollUp || scrollDown || scrollLeft || scrollRight
        if isScrolling && !wasScrolling {
            scrollStartTime = CFAbsoluteTimeGetCurrent()
            scrollAccX = 0
            scrollAccY = 0
            // QMK immediate single scroll notch on press (~32px) before MOUSEKEY_WHEEL_DELAY (100ms)
            var sdx: Int32 = 0
            var sdy: Int32 = 0
            if scrollUp { sdy += 32 }
            if scrollDown { sdy -= 32 }
            if scrollLeft { sdx += 32 }
            if scrollRight { sdx -= 32 }
            if sdx != 0 || sdy != 0 {
                postScroll(dx: sdx, dy: sdy)
            }
        }
        updateTimerState()
    }

    private func updateTimerState() {
        let active = moveUp || moveDown || moveLeft || moveRight
            || scrollUp || scrollDown || scrollLeft || scrollRight
        if active {
            startTimerIfNeeded()
        } else {
            stopTimer()
        }
    }

    private func startTimerIfNeeded() {
        guard timer == nil else { return }
        let t = DispatchSource.makeTimerSource(queue: queue)
        // Match QMK MOUSEKEY_INTERVAL = 6ms (~166.7Hz)
        let dt = 0.006
        t.schedule(deadline: .now(), repeating: dt, leeway: .milliseconds(1))
        t.setEventHandler { [weak self] in
            self?.tick(dt: dt)
        }
        t.resume()
        timer = t
    }

    private func stopTimer() {
        timer?.cancel()
        timer = nil
        subPixelX = 0
        subPixelY = 0
        scrollAccX = 0
        scrollAccY = 0
    }

    private func tick(dt: Double) {
        var dx: Double = 0
        var dy: Double = 0
        if moveLeft { dx -= 1 }
        if moveRight { dx += 1 }
        if moveUp { dy -= 1 }
        if moveDown { dy += 1 }

        if dx != 0 || dy != 0 {
            // Normalize diagonal vector
            if dx != 0 && dy != 0 {
                let inv = 1.0 / sqrt(2.0)
                dx *= inv
                dy *= inv
            }

            let elapsedMs = (CFAbsoluteTimeGetCurrent() - moveStartTime) * 1000.0
            // Exact QMK mousekey.c algorithm:
            // MOUSEKEY_DELAY (10ms) wait after initial step, then LINEAR ramp over MOUSEKEY_TIME_TO_MAX * MOUSEKEY_INTERVAL
            let moveDelayMs = 10.0
            if elapsedMs >= moveDelayMs {
                let rampMs = elapsedMs - moveDelayMs
                let accelDenom = max(Double(settings.accelTimeMs), 1.0)
                let progress = min(max(rampMs / accelDenom, 0.0), 1.0)
                var speed = settings.baseSpeed + (settings.maxSpeed - settings.baseSpeed) * progress

                if slowHeld { speed *= settings.slowMultiplier }
                if fastHeld { speed *= settings.fastMultiplier }

                subPixelX += dx * speed * dt
                subPixelY += dy * speed * dt

                let stepX = trunc(subPixelX)
                let stepY = trunc(subPixelY)
                if stepX != 0 || stepY != 0 {
                    subPixelX -= stepX
                    subPixelY -= stepY
                    moveCursor(dx: stepX, dy: stepY)
                }
            }
        }

        var sdx: Double = 0
        var sdy: Double = 0
        if scrollUp { sdy += 1 }
        if scrollDown { sdy -= 1 }
        if scrollLeft { sdx += 1 }
        if scrollRight { sdx -= 1 }

        if sdx != 0 || sdy != 0 {
            let scrollElapsedMs = (CFAbsoluteTimeGetCurrent() - scrollStartTime) * 1000.0
            // QMK MOUSEKEY_WHEEL_DELAY (100ms) + gradual quadratic wheel ramp (MOUSEKEY_WHEEL_TIME_TO_MAX)
            let wheelDelayMs = 100.0
            if scrollElapsedMs >= wheelDelayMs {
                let progress = min(max((scrollElapsedMs - wheelDelayMs) / 1200.0, 0.0), 1.0)
                // Smooth 166Hz pixel scroll matching QMK MOUSEKEY_WHEEL_MAX_SPEED = 8 + macOS wheel scaling
                let baseWheel = settings.scrollSpeed * 0.28
                var scrollRate = baseWheel + (settings.scrollSpeed - baseWheel) * progress
                if slowHeld { scrollRate *= settings.slowMultiplier }
                if fastHeld { scrollRate *= settings.fastMultiplier }

                scrollAccX += sdx * scrollRate * dt
                scrollAccY += sdy * scrollRate * dt

                let sx = Int32(trunc(scrollAccX))
                let sy = Int32(trunc(scrollAccY))
                if sx != 0 || sy != 0 {
                    scrollAccX -= Double(sx)
                    scrollAccY -= Double(sy)
                    postScroll(dx: sx, dy: sy)
                }
            }
        }
    }

    private func currentCursorPoint() -> CGPoint {
        return CGEvent(source: nil)?.location ?? .zero
    }

    private func clampedPoint(_ pt: CGPoint) -> CGPoint {
        var displayCount: UInt32 = 0
        CGGetActiveDisplayList(0, nil, &displayCount)
        if displayCount == 0 { return pt }

        var displays = [CGDirectDisplayID](repeating: 0, count: Int(displayCount))
        CGGetActiveDisplayList(displayCount, &displays, &displayCount)

        // If point already lies inside any active display, allow it directly
        for d in displays {
            let bounds = CGDisplayBounds(d)
            if bounds.contains(pt) {
                return pt
            }
        }

        // Otherwise clamp to closest display
        var best = pt
        var bestDist = Double.greatestFiniteMagnitude
        for d in displays {
            let b = CGDisplayBounds(d)
            let cx = min(max(pt.x, b.minX), b.maxX - 1)
            let cy = min(max(pt.y, b.minY), b.maxY - 1)
            let dist = hypot(Double(pt.x - cx), Double(pt.y - cy))
            if dist < bestDist {
                bestDist = dist
                best = CGPoint(x: cx, y: cy)
            }
        }
        return best
    }

    private func moveCursor(dx: Double, dy: Double) {
        let cur = currentCursorPoint()
        let next = clampedPoint(CGPoint(x: cur.x + dx, y: cur.y + dy))

        let eventType: CGEventType
        let button: CGMouseButton
        if leftButtonDown {
            eventType = .leftMouseDragged
            button = .left
        } else if rightButtonDown {
            eventType = .rightMouseDragged
            button = .right
        } else if middleButtonDown {
            eventType = .otherMouseDragged
            button = .center
        } else {
            eventType = .mouseMoved
            button = .left
        }

        if let ev = CGEvent(mouseEventSource: eventSource, mouseType: eventType, mouseCursorPosition: next, mouseButton: button) {
            ev.setIntegerValueField(.eventSourceUserData, value: MouseController.selfEventTag)
            ev.flags = []
            ev.setDoubleValueField(.mouseEventDeltaX, value: dx)
            ev.setDoubleValueField(.mouseEventDeltaY, value: dy)
            ev.post(tap: .cghidEventTap)
        }
    }

    private func handleButton(button: CGMouseButton, pressed: Bool, flags: CGEventFlags) {
        let pos = currentCursorPoint()
        let eventType: CGEventType

        switch button {
        case .left:
            if leftButtonDown == pressed { return }
            leftButtonDown = pressed
            eventType = pressed ? .leftMouseDown : .leftMouseUp
        case .right:
            if rightButtonDown == pressed { return }
            rightButtonDown = pressed
            eventType = pressed ? .rightMouseDown : .rightMouseUp
        default:
            if middleButtonDown == pressed { return }
            middleButtonDown = pressed
            eventType = pressed ? .otherMouseDown : .otherMouseUp
        }

        if pressed && button == .left {
            let now = CFAbsoluteTimeGetCurrent()
            let dist = hypot(Double(pos.x - lastClickPos.x), Double(pos.y - lastClickPos.y))
            if (now - lastClickTime) < 0.35 && dist < 8.0 {
                clickCount = min(clickCount + 1, 3)
            } else {
                clickCount = 1
            }
            lastClickTime = now
            lastClickPos = pos
        }

        if let ev = CGEvent(mouseEventSource: eventSource, mouseType: eventType, mouseCursorPosition: pos, mouseButton: button) {
            ev.setIntegerValueField(.eventSourceUserData, value: MouseController.selfEventTag)
            if button == .left {
                ev.setIntegerValueField(.mouseEventClickState, value: clickCount)
            }
            // Always set flags explicitly (including empty []) so macOS never inherits
            // stale Control/Command flags from layer holds or previous shortcuts (e.g. Ctrl+Tab -> Right-Click)!
            ev.flags = flags
            ev.post(tap: .cghidEventTap)
        }
    }

    private func postScroll(dx: Int32, dy: Int32) {
        if let ev = CGEvent(
            scrollWheelEvent2Source: eventSource,
            units: .pixel,
            wheelCount: 2,
            wheel1: dy,
            wheel2: dx,
            wheel3: 0
        ) {
            ev.setIntegerValueField(.eventSourceUserData, value: MouseController.selfEventTag)
            ev.flags = []
            ev.post(tap: .cghidEventTap)
        }
    }
}
