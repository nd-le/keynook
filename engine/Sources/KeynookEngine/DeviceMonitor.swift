import Foundation
import IOKit
import IOKit.hid
import CoreGraphics

/// Passively observes HID keyboards to:
/// 1. List connected keyboards (e.g., Apple Internal Keyboard vs external USB/BT keyboards)
/// 2. Track whether a physical key press originated from an external keyboard so
///    Keynook can automatically bypass external keyboards when "Built-in only" is enabled.
final class DeviceMonitor {
    private var manager: IOHIDManager?
    private let lock = NSLock()
    private var devices: [UInt: ConnectedKeyboard] = [:]
    /// Maps CGKeyCode -> (isBuiltIn, timestamp)
    private var recentKeySources: [CGKeyCode: (isBuiltIn: Bool, timestamp: CFAbsoluteTime)] = [:]
    private var lastAnyExternalEventTime: CFAbsoluteTime = 0
    private var lastAnyBuiltInEventTime: CFAbsoluteTime = 0

    var onDevicesChanged: (() -> Void)?

    func start() {
        let mgr = IOHIDManagerCreate(kCFAllocatorDefault, IOOptionBits(kIOHIDOptionsTypeNone))
        self.manager = mgr

        let matching: [[String: Any]] = [
            [
                kIOHIDDeviceUsagePageKey as String: kHIDPage_GenericDesktop,
                kIOHIDDeviceUsageKey as String: kHIDUsage_GD_Keyboard
            ]
        ]
        IOHIDManagerSetDeviceMatchingMultiple(mgr, matching as CFArray)

        let selfPtr = Unmanaged.passUnretained(self).toOpaque()

        IOHIDManagerRegisterDeviceMatchingCallback(mgr, { context, _, _, device in
            guard let context else { return }
            let monitor = Unmanaged<DeviceMonitor>.fromOpaque(context).takeUnretainedValue()
            monitor.handleDeviceAdded(device)
        }, selfPtr)

        IOHIDManagerRegisterDeviceRemovalCallback(mgr, { context, _, _, device in
            guard let context else { return }
            let monitor = Unmanaged<DeviceMonitor>.fromOpaque(context).takeUnretainedValue()
            monitor.handleDeviceRemoved(device)
        }, selfPtr)

        IOHIDManagerRegisterInputValueCallback(mgr, { context, _, _, value in
            guard let context else { return }
            let monitor = Unmanaged<DeviceMonitor>.fromOpaque(context).takeUnretainedValue()
            monitor.handleInputValue(value)
        }, selfPtr)

        IOHIDManagerScheduleWithRunLoop(mgr, CFRunLoopGetMain(), CFRunLoopMode.defaultMode.rawValue)
        let result = IOHIDManagerOpen(mgr, IOOptionBits(kIOHIDOptionsTypeNone))
        if result != kIOReturnSuccess {
            // Input Monitoring permission may not be granted yet; DeviceMonitor degrades gracefully
            // and still enumerates what macOS permits without breaking CGEventTap.
            fputs("[Keynook] IOHIDManagerOpen returned \(result) (optional Input Monitoring for per-keyboard filtering)\n", stderr)
        }
    }

    func stop() {
        if let mgr = manager {
            IOHIDManagerUnscheduleFromRunLoop(mgr, CFRunLoopGetMain(), CFRunLoopMode.defaultMode.rawValue)
            IOHIDManagerClose(mgr, IOOptionBits(kIOHIDOptionsTypeNone))
        }
        manager = nil
    }

    func connectedKeyboards() -> [ConnectedKeyboard] {
        lock.lock()
        defer { lock.unlock() }
        return Array(devices.values).sorted { lhs, rhs in
            if lhs.isBuiltIn != rhs.isBuiltIn { return lhs.isBuiltIn }
            return lhs.product < rhs.product
        }
    }

    /// Returns true if the given CGKeyCode event almost certainly came from an external keyboard
    /// (such as an external mechanical keyboard) rather than the MacBook's built-in keyboard.
    func isLikelyFromExternalKeyboard(keyCode: CGKeyCode) -> Bool {
        lock.lock()
        defer { lock.unlock() }

        let now = CFAbsoluteTimeGetCurrent()
        // If no external keyboards are connected, always treat as built-in.
        let hasExternal = devices.values.contains { !$0.isBuiltIn }
        if !hasExternal { return false }

        if let entry = recentKeySources[keyCode], (now - entry.timestamp) < 0.08 {
            return !entry.isBuiltIn
        }

        // Fallback: if an external keyboard was active within the last 40ms and built-in wasn't
        if (now - lastAnyExternalEventTime) < 0.04 && (now - lastAnyBuiltInEventTime) > 0.08 {
            return true
        }
        return false
    }

    private func handleDeviceAdded(_ device: IOHIDDevice) {
        let key = UInt(bitPattern: Unmanaged.passUnretained(device).toOpaque())
        let product = (IOHIDDeviceGetProperty(device, kIOHIDProductKey as CFString) as? String) ?? "Unknown Keyboard"
        let vendorId = (IOHIDDeviceGetProperty(device, kIOHIDVendorIDKey as CFString) as? Int) ?? 0
        let productId = (IOHIDDeviceGetProperty(device, kIOHIDProductIDKey as CFString) as? Int) ?? 0
        let transport = (IOHIDDeviceGetProperty(device, kIOHIDTransportKey as CFString) as? String) ?? "Unknown"
        let builtInProp = (IOHIDDeviceGetProperty(device, kIOHIDBuiltInKey as CFString) as? Bool) ?? false

        // Ignore virtual/synthetic HID devices if any
        let lowerProduct = product.lowercased()
        let isBuiltIn = builtInProp
            || transport.uppercased() == "SPI"
            || transport.uppercased() == "FIFO"
            || lowerProduct.contains("apple internal")

        let kb = ConnectedKeyboard(
            id: "\(vendorId):\(productId):\(key)",
            product: product,
            vendorId: vendorId,
            productId: productId,
            transport: transport,
            isBuiltIn: isBuiltIn
        )

        lock.lock()
        devices[key] = kb
        lock.unlock()

        onDevicesChanged?()
    }

    private func handleDeviceRemoved(_ device: IOHIDDevice) {
        let key = UInt(bitPattern: Unmanaged.passUnretained(device).toOpaque())
        lock.lock()
        devices.removeValue(forKey: key)
        lock.unlock()
        onDevicesChanged?()
    }

    private func handleInputValue(_ value: IOHIDValue) {
        let element = IOHIDValueGetElement(value)
        let usagePage = IOHIDElementGetUsagePage(element)
        guard usagePage == UInt32(kHIDPage_KeyboardOrKeypad) else { return }

        let usage = IOHIDElementGetUsage(element)
        guard usage >= 0x04 && usage <= 0xE7 else { return }

        let device = IOHIDElementGetDevice(element)
        let devKey = UInt(bitPattern: Unmanaged.passUnretained(device).toOpaque())

        lock.lock()
        let isBuiltIn = devices[devKey]?.isBuiltIn ?? true
        let now = CFAbsoluteTimeGetCurrent()
        if let cgCode = KeyCodes.hidUsageToCGKeyCode[usage] {
            recentKeySources[cgCode] = (isBuiltIn: isBuiltIn, timestamp: now)
        }
        if isBuiltIn {
            lastAnyBuiltInEventTime = now
        } else {
            lastAnyExternalEventTime = now
        }
        lock.unlock()
    }
}
