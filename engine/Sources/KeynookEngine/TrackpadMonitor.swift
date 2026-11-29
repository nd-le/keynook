import Foundation
import CoreGraphics

// Exact C ABI layout of Apple's MultitouchSupport.framework MTTouch struct (macOS 12–15, arm64 & x86_64)
private struct MTPoint {
    var x: Float
    var y: Float
}

private struct MTReadout {
    var position: MTPoint
    var velocity: MTPoint
}

private struct MTTouch {
    var frame: Int32
    var timestamp: Double
    var identifier: Int32
    var state: Int32
    var foo3: Int32
    var foo4: Int32
    var normalized: MTReadout
    var size: Float
    var zero1: Int32
    var angle: Float
    var majorAxis: Float
    var minorAxis: Float
    var mm: MTReadout
    var zero2_0: Int32
    var zero2_1: Int32
    var unk2: Float
}

private typealias MTContactCallback = @convention(c) (
    UnsafeMutableRawPointer?,
    UnsafeMutableRawPointer?,
    Int32,
    Double,
    Int32
) -> Int32

private typealias MTDeviceCreateListFn = @convention(c) () -> Unmanaged<CFArray>?
private typealias MTRegisterCallbackFn = @convention(c) (UnsafeMutableRawPointer, MTContactCallback) -> Void
private typealias MTUnregisterCallbackFn = @convention(c) (UnsafeMutableRawPointer, MTContactCallback) -> Void
private typealias MTDeviceStartFn = @convention(c) (UnsafeMutableRawPointer, Int32) -> Void
private typealias MTDeviceStopFn = @convention(c) (UnsafeMutableRawPointer) -> Void

private let mtCallbackTrampoline: MTContactCallback = { _, rawTouches, count, _, _ in
    let typed = rawTouches?.assumingMemoryBound(to: MTTouch.self)
    TrackpadMonitor.sharedInstance?.handleFrame(touches: typed, count: Int(count))
    return 0
}

/// Observes raw MacBook trackpad multitouch frames via Apple's MultitouchSupport.framework
/// to turn stationary thumb rests in the top-left / top-right corners into momentary layers
/// while keeping normal cursor movement, clicking, and multi-finger gestures 100% intact.
final class TrackpadMonitor {
    fileprivate static weak var sharedInstance: TrackpadMonitor?

    private var frameworkHandle: UnsafeMutableRawPointer?
    private var devices: [UnsafeMutableRawPointer] = []
    private var isRunning = false

    private let lock = NSLock()
    private var settings: TrackpadSettings = .default
    private var engineEnabled: Bool = true

    // Active single-touch tracking (protected by `lock`)
    private var trackedId: Int32? = nil
    private var startX: Float = 0
    private var startY: Float = 0
    private var cancelledAsMouse: Bool = false
    private var lockedByTyping: Bool = false
    private var activeZone: String? = nil // "left" | "right" | nil
    private var activeLayerId: String? = nil
    private var lastTelemetryTime: CFAbsoluteTime = 0
    private var pendingReleaseWork: DispatchWorkItem? = nil

    /// Fast check used by EventTapManager to suppress hardware trackpad micro-jitter
    /// while a thumb zone is actively holding a layer.
    var isThumbZoneActive: Bool {
        lock.lock()
        let active = activeZone != nil
        lock.unlock()
        return active
    }

    /// Call whenever a physical key is pressed so a resting thumb won't accidentally
    /// cancel out of its layer due to small hand shifts while typing.
    func notifyKeyPressed() {
        lock.lock()
        if activeZone != nil {
            lockedByTyping = true
        }
        lock.unlock()
    }

    /// Called on the main thread whenever the active thumb zone layer changes.
    /// `layerId == nil` means no thumb zone is currently active.
    var onZoneLayerChanged: ((_ zone: String?, _ layerId: String?) -> Void)?

    /// Optional throttled (~30Hz) live touch visualization callback (called on main thread).
    var onTouchTelemetry: ((TelemetryEvent) -> Void)?

    /// Checked before allocating/dispatching live touch telemetry (e.g. only when configurator is focused).
    var shouldEmitTelemetry: (() -> Bool)?

    init() {
        TrackpadMonitor.sharedInstance = self
    }

    deinit {
        stop()
    }

    func update(settings newSettings: TrackpadSettings?, engineEnabled: Bool) {
        let resolved = newSettings ?? .default
        let shouldRun = engineEnabled && resolved.enabled && (resolved.leftZoneLayerId != nil || resolved.rightZoneLayerId != nil || (shouldEmitTelemetry?() == true))

        lock.lock()
        self.settings = resolved
        self.engineEnabled = engineEnabled
        lock.unlock()

        if engineEnabled && resolved.enabled {
            if !isRunning { start() }
        } else {
            if isRunning { stop() }
        }
        _ = shouldRun
    }

    func start() {
        guard !isRunning else { return }
        if frameworkHandle == nil {
            frameworkHandle = dlopen("/System/Library/PrivateFrameworks/MultitouchSupport.framework/MultitouchSupport", RTLD_LAZY)
        }
        guard let h = frameworkHandle,
              let createListSym = dlsym(h, "MTDeviceCreateList"),
              let regSym = dlsym(h, "MTRegisterContactFrameCallback"),
              let startSym = dlsym(h, "MTDeviceStart") else {
            fputs("[Keynook] MultitouchSupport.framework unavailable.\n", stderr)
            return
        }

        let createList = unsafeBitCast(createListSym, to: MTDeviceCreateListFn.self)
        let registerCb = unsafeBitCast(regSym, to: MTRegisterCallbackFn.self)
        let startDev = unsafeBitCast(startSym, to: MTDeviceStartFn.self)

        guard let cfList = createList()?.takeRetainedValue() else { return }
        let count = CFArrayGetCount(cfList)
        guard count > 0 else { return }

        var started: [UnsafeMutableRawPointer] = []
        for i in 0..<count {
            if let rawPtr = CFArrayGetValueAtIndex(cfList, i) {
                let mutPtr = UnsafeMutableRawPointer(mutating: rawPtr)
                registerCb(mutPtr, mtCallbackTrampoline)
                startDev(mutPtr, 0)
                started.append(mutPtr)
            }
        }
        self.devices = started
        self.isRunning = !started.isEmpty
        if isRunning {
            fputs("[Keynook] TrackpadMonitor started (\(started.count) device(s)).\n", stderr)
        }
    }

    func stop() {
        guard isRunning else { return }
        if let h = frameworkHandle,
           let unregSym = dlsym(h, "MTUnregisterContactFrameCallback"),
           let stopSym = dlsym(h, "MTDeviceStop") {
            let unregCb = unsafeBitCast(unregSym, to: MTUnregisterCallbackFn.self)
            let stopDev = unsafeBitCast(stopSym, to: MTDeviceStopFn.self)
            for dev in devices {
                unregCb(dev, mtCallbackTrampoline)
                stopDev(dev)
            }
        }
        devices.removeAll()
        isRunning = false

        lock.lock()
        let hadActive = activeZone != nil
        pendingReleaseWork?.cancel()
        pendingReleaseWork = nil
        trackedId = nil
        cancelledAsMouse = false
        lockedByTyping = false
        activeZone = nil
        activeLayerId = nil
        lock.unlock()

        if hadActive {
            DispatchQueue.main.async { [weak self] in
                self?.onZoneLayerChanged?(nil, nil)
            }
        }
    }

    fileprivate func handleFrame(touches: UnsafeMutablePointer<MTTouch>?, count: Int) {
        // Collect all touches currently on/lingering on the glass:
        // state 3 = making touch, 4 = touching, 5 = light contact, 6 = lingering stationary rest
        var allTouches: [MTTouch] = []
        if let touches, count > 0 {
            allTouches.reserveCapacity(count)
            for i in 0..<count {
                let t = touches[i]
                if t.state >= 3 && t.state <= 6 {
                    allTouches.append(t)
                }
            }
        }

        lock.lock()
        let cfg = self.settings
        let isEnabled = self.engineEnabled && cfg.enabled
        let maxPalm = Float(max(4.5, cfg.palmSizeThreshold))
        let topMinY = Float(1.0 - max(0.08, min(0.60, cfg.zoneTopPercent / 100.0)))
        let maxMove = Float(max(0.015, min(0.20, cfg.moveCancelThreshold)))

        var zoneChanged = false
        var newZone: String? = activeZone
        var newLayerId: String? = activeLayerId
        var telemetryPoint: (x: Double, y: Double, size: Double, zone: String?, touching: Bool)? = nil

        // If we already have a locked-by-typing thumb, keep tracking THAT exact finger by ID
        // even if the other hand's palm/wrist grazes the trackpad while typing ESDF!
        let trackedTouch: MTTouch? = (trackedId != nil)
            ? allTouches.first(where: { $0.identifier == trackedId })
            : nil

        // Filter out huge palm brushes when counting non-locked multi-finger gestures
        let fingerTouches = allTouches.filter { $0.size <= maxPalm }

        if !isEnabled {
            pendingReleaseWork?.cancel()
            pendingReleaseWork = nil
            trackedId = nil
            cancelledAsMouse = false
            lockedByTyping = false
            if activeZone != nil {
                activeZone = nil
                activeLayerId = nil
                newZone = nil
                newLayerId = nil
                zoneChanged = true
            }
        } else if lockedByTyping, let thumb = trackedTouch {
            // Thumb is still resting on the glass while user is actively typing on the layer!
            // Cancel any pending flicker release and keep the layer 100% rock-solid.
            pendingReleaseWork?.cancel()
            pendingReleaseWork = nil

            let now = CFAbsoluteTimeGetCurrent()
            if now - lastTelemetryTime > 0.033 {
                lastTelemetryTime = now
                telemetryPoint = (Double(thumb.normalized.position.x), Double(thumb.normalized.position.y), Double(thumb.size), activeZone, true)
            }
        } else if !lockedByTyping && fingerTouches.count > 1 {
            // 2+ intentional fingers before typing -> normal scroll/pinch/gesture, release immediately
            pendingReleaseWork?.cancel()
            pendingReleaseWork = nil
            trackedId = nil
            cancelledAsMouse = false
            if activeZone != nil {
                activeZone = nil
                activeLayerId = nil
                newZone = nil
                newLayerId = nil
                zoneChanged = true
            }
        } else if (lockedByTyping && trackedTouch == nil) || (!lockedByTyping && fingerTouches.isEmpty) {
            // Thumb lifted (or 1-2 frame feather-light contact flicker): debounce 60ms before releasing
            if activeZone != nil && pendingReleaseWork == nil {
                let work = DispatchWorkItem { [weak self] in
                    guard let self else { return }
                    self.lock.lock()
                    self.pendingReleaseWork = nil
                    let had = self.activeZone != nil
                    self.trackedId = nil
                    self.cancelledAsMouse = false
                    self.lockedByTyping = false
                    self.activeZone = nil
                    self.activeLayerId = nil
                    self.lock.unlock()
                    if had {
                        self.onZoneLayerChanged?(nil, nil)
                    }
                }
                pendingReleaseWork = work
                DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(60), execute: work)
            } else if activeZone == nil {
                trackedId = nil
                cancelledAsMouse = false
                lockedByTyping = false
            }
            let now = CFAbsoluteTimeGetCurrent()
            if now - lastTelemetryTime > 0.04 {
                lastTelemetryTime = now
                telemetryPoint = (0, 0, 0, nil, false)
            }
        } else if let t = fingerTouches.first {
            // Single non-palm finger touching -> cancel any pending flicker release
            pendingReleaseWork?.cancel()
            pendingReleaseWork = nil

            let x = t.normalized.position.x
            let y = t.normalized.position.y
            let size = t.size

            if trackedId != t.identifier {
                // Fresh single-finger touch-down (or brief reconnect in same zone)
                let wasSameZoneActive = activeZone != nil
                trackedId = t.identifier
                startX = x
                startY = y
                cancelledAsMouse = false
                if !wasSameZoneActive {
                    lockedByTyping = false
                }

                var matchedZone: String? = nil
                var matchedLayer: String? = nil
                if y >= topMinY {
                    if x < 0.46, let lid = cfg.leftZoneLayerId, !lid.isEmpty {
                        matchedZone = "left"
                        matchedLayer = lid
                    } else if x > 0.54, let lid = cfg.rightZoneLayerId, !lid.isEmpty {
                        matchedZone = "right"
                        matchedLayer = lid
                    }
                }

                if matchedZone != activeZone || matchedLayer != activeLayerId {
                    activeZone = matchedZone
                    activeLayerId = matchedLayer
                    newZone = matchedZone
                    newLayerId = matchedLayer
                    zoneChanged = true
                }
            } else if !cancelledAsMouse && !lockedByTyping && activeZone != nil {
                // Same finger still down (and no key pressed yet): if user slides past moveCancelThreshold, hand back to mouse!
                let dist = hypot(x - startX, y - startY)
                if dist > maxMove {
                    cancelledAsMouse = true
                    activeZone = nil
                    activeLayerId = nil
                    newZone = nil
                    newLayerId = nil
                    zoneChanged = true
                }
            }

            let now = CFAbsoluteTimeGetCurrent()
            if now - lastTelemetryTime > 0.033 { // ~30 Hz max for live visualizer
                lastTelemetryTime = now
                telemetryPoint = (Double(x), Double(y), Double(size), activeZone, true)
            }
        }
        lock.unlock()

        if zoneChanged {
            DispatchQueue.main.async { [weak self] in
                self?.onZoneLayerChanged?(newZone, newLayerId)
            }
        }

        if let tp = telemetryPoint, shouldEmitTelemetry?() == true {
            let ev = TelemetryEvent(
                kind: "trackpad",
                trackpadX: tp.x,
                trackpadY: tp.y,
                trackpadSize: tp.size,
                trackpadZone: tp.zone,
                trackpadTouching: tp.touching,
                timestamp: Date().timeIntervalSince1970
            )
            DispatchQueue.main.async { [weak self] in
                self?.onTouchTelemetry?(ev)
            }
        }
    }
}
