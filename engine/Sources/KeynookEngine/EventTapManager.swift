import Foundation
import CoreGraphics
import AppKit
import ApplicationServices

/// Manages the macOS CGEventTap hook, synthetic CGEvent posting, media key synthesis,
/// and optional clean hidutil Caps Lock -> F18 carrier remapping.
final class EventTapManager: OutputEmitter {
    static let selfEventTag: Int64 = MouseController.selfEventTag // 0x4D4F5258 ("MORX")

    private var eventTap: CFMachPort?
    private var runLoopSource: CFRunLoopSource?
    private let eventSource = CGEventSource(stateID: .privateState)
    private let engine: KeymapEngine
    private let deviceMonitor: DeviceMonitor
    private let trackpadMonitor: TrackpadMonitor

    /// Tracks previous physical modifier state for .flagsChanged edge detection
    private var prevDeviceFlags: UInt64 = 0
    private var prevCapsLockFlag: Bool = false
    private var capsLockHidMapped: Bool = false

    private(set) var isTapActive: Bool = false

    init(engine: KeymapEngine, deviceMonitor: DeviceMonitor, trackpadMonitor: TrackpadMonitor) {
        self.engine = engine
        self.deviceMonitor = deviceMonitor
        self.trackpadMonitor = trackpadMonitor
        self.engine.emitter = self
    }

    static func isAccessibilityGranted() -> Bool {
        return AXIsProcessTrusted()
    }

    static func requestAccessibilityPermission() -> Bool {
        let options = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
        return AXIsProcessTrustedWithOptions(options)
    }

    @discardableResult
    func start() -> Bool {
        if isTapActive { return true }
        guard Self.isAccessibilityGranted() else {
            fputs("[Keynook] Accessibility permission not yet granted. Waiting...\n", stderr)
            return false
        }

        let mask: CGEventMask =
            (1 << CGEventType.keyDown.rawValue) |
            (1 << CGEventType.keyUp.rawValue) |
            (1 << CGEventType.flagsChanged.rawValue) |
            (1 << CGEventType.mouseMoved.rawValue)

        let selfPtr = Unmanaged.passUnretained(self).toOpaque()

        guard let tap = CGEvent.tapCreate(
            tap: .cgSessionEventTap,
            place: .headInsertEventTap,
            options: .defaultTap,
            eventsOfInterest: mask,
            callback: { proxy, type, event, refcon -> Unmanaged<CGEvent>? in
                guard let refcon else { return Unmanaged.passUnretained(event) }
                let mgr = Unmanaged<EventTapManager>.fromOpaque(refcon).takeUnretainedValue()
                return mgr.handleTapEvent(proxy: proxy, type: type, event: event)
            },
            userInfo: selfPtr
        ) else {
            fputs("[Keynook] Failed to create CGEventTap.\n", stderr)
            return false
        }

        self.eventTap = tap
        let source = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, tap, 0)
        self.runLoopSource = source
        CFRunLoopAddSource(CFRunLoopGetMain(), source, .commonModes)
        CGEvent.tapEnable(tap: tap, enable: true)
        self.isTapActive = true

        applyCapsLockHidMappingIfNeeded()
        fputs("[Keynook] CGEventTap active!\n", stderr)
        return true
    }

    func stop() {
        restoreCapsLockHidMapping()
        if let tap = eventTap {
            CGEvent.tapEnable(tap: tap, enable: false)
        }
        if let source = runLoopSource {
            CFRunLoopRemoveSource(CFRunLoopGetMain(), source, .commonModes)
        }
        eventTap = nil
        runLoopSource = nil
        isTapActive = false
    }

    func applyCapsLockHidMappingIfNeeded() {
        let shouldMap = engine.enabled && engine.config.settings.remapCapsLockHid && isTapActive
        if shouldMap && !capsLockHidMapped {
            // Remap Caps Lock (0x700000039) -> F18 (0x70000006D) at macOS HID layer (no sudo needed!)
            // This eliminates the macOS Caps Lock delay & green LED toggle while giving clean keyDown/keyUp!
            runHidutil(mappingJSON: "{\"UserKeyMapping\":[{\"HIDKeyboardModifierMappingSrc\":30064771129,\"HIDKeyboardModifierMappingDst\":30064771181}]}")
            capsLockHidMapped = true
        } else if !shouldMap && capsLockHidMapped {
            restoreCapsLockHidMapping()
        }
    }

    func restoreCapsLockHidMapping() {
        guard capsLockHidMapped else { return }
        runHidutil(mappingJSON: "{\"UserKeyMapping\":[]}")
        capsLockHidMapped = false
    }

    private func runHidutil(mappingJSON: String) {
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: "/usr/bin/hidutil")
        proc.arguments = ["property", "--set", mappingJSON]
        proc.standardOutput = Pipe()
        proc.standardError = Pipe()
        try? proc.run()
    }

    // MARK: - CGEventTap Callback

    private func handleTapEvent(proxy: CGEventTapProxy, type: CGEventType, event: CGEvent) -> Unmanaged<CGEvent>? {
        if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
            if let tap = eventTap {
                CGEvent.tapEnable(tap: tap, enable: true)
            }
            return Unmanaged.passUnretained(event)
        }

        // 1. NEVER intercept our own synthetic events
        if event.getIntegerValueField(.eventSourceUserData) == Self.selfEventTag {
            return Unmanaged.passUnretained(event)
        }

        // 2. Pass through if engine is paused
        guard engine.enabled else {
            return Unmanaged.passUnretained(event)
        }

        // 2.5 Suppress hardware trackpad cursor micro-jitter while a thumb zone holds a layer.
        // Keynook's own mouse keys (ESDF) already passed step 1 via selfEventTag.
        if type == .mouseMoved {
            return trackpadMonitor.isThumbZoneActive ? nil : Unmanaged.passUnretained(event)
        }

        var keyCode = CGKeyCode(event.getIntegerValueField(.keyboardEventKeycode))

        // 3. Built-in MacBook keyboard filter (auto-bypass external keyboards)
        if engine.config.settings.builtInKeyboardOnly {
            if deviceMonitor.isLikelyFromExternalKeyboard(keyCode: keyCode) {
                return Unmanaged.passUnretained(event)
            }
        }

        // 4. Translate hidutil F18 carrier back to logical "caps_lock"
        if capsLockHidMapped && keyCode == 79 {
            keyCode = 57
        }

        guard let keyId = KeyCodes.cgKeyCodeToPhysicalId[keyCode] else {
            return Unmanaged.passUnretained(event)
        }

        // Pass through physical Fn key unless explicitly mapped to something non-transparent
        if keyId == "fn" {
            let baseFn = engine.config.layers.first?.keys["fn"]
            if baseFn == nil || (baseFn?.tap.type == .transparent && baseFn?.hold == nil) {
                return Unmanaged.passUnretained(event)
            }
        }

        switch type {
        case .keyDown:
            let isRepeat = event.getIntegerValueField(.keyboardEventAutorepeat) != 0
            if !isRepeat {
                trackpadMonitor.notifyKeyPressed()
            }
            let swallowed = engine.handlePhysicalKey(keyId: keyId, down: true, isAutorepeat: isRepeat)
            return swallowed ? nil : Unmanaged.passUnretained(event)

        case .keyUp:
            let swallowed = engine.handlePhysicalKey(keyId: keyId, down: false, isAutorepeat: false)
            return swallowed ? nil : Unmanaged.passUnretained(event)

        case .flagsChanged:
            let rawFlags = event.flags.rawValue
            if keyCode == 57 {
                // Fallback when hidutil mapping isn't active: treat toggle as quick tap
                let isNowOn = event.flags.contains(.maskAlphaShift)
                if isNowOn != prevCapsLockFlag {
                    prevCapsLockFlag = isNowOn
                    _ = engine.handlePhysicalKey(keyId: "caps_lock", down: true, isAutorepeat: false)
                    _ = engine.handlePhysicalKey(keyId: "caps_lock", down: false, isAutorepeat: false)
                    return nil
                }
                return Unmanaged.passUnretained(event)
            }

            if let isDown = detectModifierEdge(keyCode: keyCode, rawFlags: rawFlags) {
                prevDeviceFlags = rawFlags
                let swallowed = engine.handlePhysicalKey(keyId: keyId, down: isDown, isAutorepeat: false)
                return swallowed ? nil : Unmanaged.passUnretained(event)
            }
            prevDeviceFlags = rawFlags
            return Unmanaged.passUnretained(event)

        default:
            return Unmanaged.passUnretained(event)
        }
    }

    private func detectModifierEdge(keyCode: CGKeyCode, rawFlags: UInt64) -> Bool? {
        let mask: UInt64
        switch keyCode {
        case 56: mask = KeyCodes.nxDeviceLShiftMask
        case 60: mask = KeyCodes.nxDeviceRShiftMask
        case 59: mask = KeyCodes.nxDeviceLCtrlMask
        case 62: mask = KeyCodes.nxDeviceRCtrlMask
        case 58: mask = KeyCodes.nxDeviceLOptMask
        case 61: mask = KeyCodes.nxDeviceROptMask
        case 55: mask = KeyCodes.nxDeviceLCmdMask
        case 54: mask = KeyCodes.nxDeviceRCmdMask
        case 63: mask = CGEventFlags.maskSecondaryFn.rawValue
        default: return nil
        }

        let isNowDown = (rawFlags & mask) != 0
        let wasDown = (prevDeviceFlags & mask) != 0
        if isNowDown == wasDown {
            return nil
        }
        return isNowDown
    }

    // MARK: - OutputEmitter Implementation

    func emitKey(keyCode: CGKeyCode, down: Bool, flags: CGEventFlags, isAutorepeat: Bool) {
        guard let ev = CGEvent(keyboardEventSource: eventSource, virtualKey: keyCode, keyDown: down) else { return }
        ev.flags = flags
        ev.setIntegerValueField(.eventSourceUserData, value: Self.selfEventTag)
        if isAutorepeat {
            ev.setIntegerValueField(.keyboardEventAutorepeat, value: 1)
        }
        ev.post(tap: .cghidEventTap)
    }

    func emitModifierFlagsChanged(keyCode: CGKeyCode, flags: CGEventFlags) {
        guard let ev = CGEvent(keyboardEventSource: eventSource, virtualKey: keyCode, keyDown: !flags.isEmpty) else { return }
        ev.type = .flagsChanged
        ev.flags = flags
        ev.setIntegerValueField(.eventSourceUserData, value: Self.selfEventTag)
        ev.post(tap: .cghidEventTap)
    }

    func emitMediaKey(_ kind: MediaActionKind, down: Bool) {
        // Spotlight and Mission Control use standard key combinations or system shortcuts
        switch kind {
        case .spotlight:
            if down {
                emitKey(keyCode: 49, down: true, flags: .maskCommand, isAutorepeat: false)
                emitKey(keyCode: 49, down: false, flags: .maskCommand, isAutorepeat: false)
            }
            return
        case .missionControl:
            if down {
                emitKey(keyCode: 126, down: true, flags: .maskControl, isAutorepeat: false)
                emitKey(keyCode: 126, down: false, flags: .maskControl, isAutorepeat: false)
            }
            return
        default:
            break
        }

        // NX_KEYTYPE values from IOKit/hidsystem/ev_keymap.h
        let nxKeyType: Int32
        switch kind {
        case .volumeUp:       nxKeyType = 0  // NX_KEYTYPE_SOUND_UP
        case .volumeDown:     nxKeyType = 1  // NX_KEYTYPE_SOUND_DOWN
        case .brightnessUp:   nxKeyType = 2  // NX_KEYTYPE_BRIGHTNESS_UP
        case .brightnessDown: nxKeyType = 3  // NX_KEYTYPE_BRIGHTNESS_DOWN
        case .mute:           nxKeyType = 7  // NX_KEYTYPE_MUTE
        case .playPause:      nxKeyType = 16 // NX_KEYTYPE_PLAY
        case .nextTrack:      nxKeyType = 17 // NX_KEYTYPE_NEXT
        case .prevTrack:      nxKeyType = 18 // NX_KEYTYPE_PREVIOUS
        case .missionControl, .spotlight: return
        }

        let flagsInt = down ? 0xA00 : 0xB00
        let data1 = Int((nxKeyType << 16) | Int32(flagsInt))
        if let nsEvent = NSEvent.otherEvent(
            with: .systemDefined,
            location: .zero,
            modifierFlags: NSEvent.ModifierFlags(rawValue: UInt(flagsInt)),
            timestamp: 0,
            windowNumber: 0,
            context: nil,
            subtype: 8,
            data1: data1,
            data2: -1
        ), let cgEvent = nsEvent.cgEvent {
            cgEvent.setIntegerValueField(.eventSourceUserData, value: Self.selfEventTag)
            cgEvent.post(tap: .cghidEventTap)
        }
    }
}
