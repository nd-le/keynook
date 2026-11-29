import Foundation
import CoreGraphics

/// Bidirectional mapping between Keynook logical key IDs, macOS CGKeyCodes,
/// HID Usage IDs (for IOHIDManager matching), and shifted symbol definitions.
struct KeySpec {
    let keyCode: CGKeyCode
    let shift: Bool
    let isModifier: Bool
    let modFlag: CGEventFlags
    let deviceModMask: UInt64
}

enum KeyCodes {
    // Device-dependent left/right modifier masks from IOKit/hidsystem/IOLLEvent.h
    static let nxDeviceLCtrlMask: UInt64   = 0x00000001
    static let nxDeviceLShiftMask: UInt64  = 0x00000002
    static let nxDeviceRShiftMask: UInt64  = 0x00000004
    static let nxDeviceLCmdMask: UInt64    = 0x00000008
    static let nxDeviceRCmdMask: UInt64    = 0x00000010
    static let nxDeviceLOptMask: UInt64    = 0x00000020
    static let nxDeviceROptMask: UInt64    = 0x00000040
    static let nxDeviceRCtrlMask: UInt64   = 0x00002000

    /// Physical CGKeyCode -> Keynook physical key ID (ANSI MacBook layout)
    static let cgKeyCodeToPhysicalId: [CGKeyCode: String] = [
        // Function row
        53: "escape",
        122: "f1", 120: "f2", 99: "f3", 118: "f4",
        96: "f5", 97: "f6", 98: "f7", 100: "f8",
        101: "f9", 109: "f10", 103: "f11", 111: "f12",

        // Number row
        50: "grave", 18: "1", 19: "2", 20: "3", 21: "4", 23: "5",
        22: "6", 26: "7", 28: "8", 25: "9", 29: "0",
        27: "minus", 24: "equal", 51: "backspace",

        // Top alpha row
        48: "tab", 12: "q", 13: "w", 14: "e", 15: "r", 17: "t",
        16: "y", 32: "u", 34: "i", 31: "o", 35: "p",
        33: "lbracket", 30: "rbracket", 42: "backslash",

        // Home row
        57: "caps_lock", 0: "a", 1: "s", 2: "d", 3: "f", 5: "g",
        4: "h", 38: "j", 40: "k", 37: "l", 41: "semicolon", 39: "quote",
        36: "enter",

        // Bottom alpha row
        56: "lshift", 6: "z", 7: "x", 8: "c", 9: "v", 11: "b",
        45: "n", 46: "m", 43: "comma", 47: "period", 44: "slash",
        60: "rshift",

        // Bottom modifier + space + arrows row
        63: "fn", 59: "lctrl", 58: "lopt", 55: "lcmd",
        49: "space",
        54: "rcmd", 61: "ropt", 62: "rctrl",
        123: "left", 126: "up", 125: "down", 124: "right",

        // Extra / virtual / hidutil keys
        79: "f18", // Used as clean Caps Lock carrier via hidutil
        80: "f19",
        90: "f20",
        117: "delete",
        115: "home",
        119: "end",
        116: "page_up",
        121: "page_down"
    ]

    /// Key ID (including shifted symbols and navigation keys) -> KeySpec for output synthesis
    static let keyIdToSpec: [String: KeySpec] = {
        var map: [String: KeySpec] = [:]

        func add(_ id: String, _ code: CGKeyCode, shift: Bool = false) {
            map[id] = KeySpec(keyCode: code, shift: shift, isModifier: false, modFlag: [], deviceModMask: 0)
        }
        func addMod(_ id: String, _ code: CGKeyCode, _ flag: CGEventFlags, _ mask: UInt64) {
            map[id] = KeySpec(keyCode: code, shift: false, isModifier: true, modFlag: flag, deviceModMask: mask)
        }

        // Letters
        add("a", 0); add("b", 11); add("c", 8); add("d", 2); add("e", 14)
        add("f", 3); add("g", 5); add("h", 4); add("i", 34); add("j", 38)
        add("k", 40); add("l", 37); add("m", 46); add("n", 45); add("o", 31)
        add("p", 35); add("q", 12); add("r", 15); add("s", 1); add("t", 17)
        add("u", 32); add("v", 9); add("w", 13); add("x", 7); add("y", 16); add("z", 6)

        // Numbers
        add("1", 18); add("2", 19); add("3", 20); add("4", 21); add("5", 23)
        add("6", 22); add("7", 26); add("8", 28); add("9", 25); add("0", 29)

        // Punctuation (unshifted)
        add("grave", 50); add("minus", 27); add("equal", 24)
        add("lbracket", 33); add("rbracket", 30); add("backslash", 42)
        add("semicolon", 41); add("quote", 39)
        add("comma", 43); add("period", 47); add("slash", 44)

        // First-class shifted symbols
        add("tilde", 50, shift: true)
        add("exclaim", 18, shift: true)
        add("at", 19, shift: true)
        add("hash", 20, shift: true)
        add("dollar", 21, shift: true)
        add("percent", 23, shift: true)
        add("caret", 22, shift: true)
        add("ampersand", 26, shift: true)
        add("asterisk", 28, shift: true)
        add("lparen", 25, shift: true)
        add("rparen", 29, shift: true)
        add("underscore", 27, shift: true)
        add("plus", 24, shift: true)
        add("lbrace", 33, shift: true)
        add("rbrace", 30, shift: true)
        add("pipe", 42, shift: true)
        add("colon", 41, shift: true)
        add("dquote", 39, shift: true)
        add("lt", 43, shift: true)
        add("gt", 47, shift: true)
        add("question", 44, shift: true)

        // Editing & Navigation
        add("escape", 53); add("tab", 48); add("enter", 36); add("space", 49)
        add("backspace", 51); add("delete", 117)
        add("left", 123); add("right", 124); add("down", 125); add("up", 126)
        add("home", 115); add("end", 119); add("page_up", 116); add("page_down", 121)

        // Function keys
        add("f1", 122); add("f2", 120); add("f3", 99); add("f4", 118)
        add("f5", 96); add("f6", 97); add("f7", 98); add("f8", 100)
        add("f9", 101); add("f10", 109); add("f11", 103); add("f12", 111)
        add("f13", 105); add("f14", 107); add("f15", 113); add("f16", 106)
        add("f17", 64); add("f18", 79); add("f19", 80); add("f20", 90)

        // Modifiers
        addMod("lshift", 56, .maskShift, nxDeviceLShiftMask)
        addMod("rshift", 60, .maskShift, nxDeviceRShiftMask)
        addMod("lctrl", 59, .maskControl, nxDeviceLCtrlMask)
        addMod("rctrl", 62, .maskControl, nxDeviceRCtrlMask)
        addMod("lopt", 58, .maskAlternate, nxDeviceLOptMask)
        addMod("ropt", 61, .maskAlternate, nxDeviceROptMask)
        addMod("lcmd", 55, .maskCommand, nxDeviceLCmdMask)
        addMod("rcmd", 54, .maskCommand, nxDeviceRCmdMask)
        addMod("caps_lock", 57, .maskAlphaShift, 0)
        addMod("fn", 63, .maskSecondaryFn, 0)

        return map
    }()

    /// Convert a list of ModifierNames into CGEventFlags
    static func flags(for mods: [ModifierName]?) -> CGEventFlags {
        guard let mods else { return [] }
        var result: CGEventFlags = []
        for m in mods {
            switch m {
            case .lcmd, .rcmd: result.insert(.maskCommand)
            case .lopt, .ropt: result.insert(.maskAlternate)
            case .lctrl, .rctrl: result.insert(.maskControl)
            case .lshift, .rshift: result.insert(.maskShift)
            case .hyper:
                result.formUnion([.maskCommand, .maskAlternate, .maskControl, .maskShift])
            case .meh:
                result.formUnion([.maskAlternate, .maskControl, .maskShift])
            }
        }
        return result
    }

    /// KeyCodes to emit flagsChanged for a ModifierName
    static func primaryKeyCode(for mod: ModifierName) -> CGKeyCode? {
        switch mod {
        case .lcmd: return 55
        case .rcmd: return 54
        case .lopt: return 58
        case .ropt: return 61
        case .lctrl: return 59
        case .rctrl: return 62
        case .lshift: return 56
        case .rshift: return 60
        case .hyper, .meh: return nil
        }
    }

    /// USB HID Usage ID (Page 0x07) -> macOS CGKeyCode (for matching IOHIDManager events)
    static let hidUsageToCGKeyCode: [UInt32: CGKeyCode] = [
        0x04: 0, 0x05: 11, 0x06: 8, 0x07: 2, 0x08: 14, 0x09: 3, 0x0A: 5, 0x0B: 4,
        0x0C: 34, 0x0D: 38, 0x0E: 40, 0x0F: 37, 0x10: 46, 0x11: 45, 0x12: 31, 0x13: 35,
        0x14: 12, 0x15: 15, 0x16: 1, 0x17: 17, 0x18: 32, 0x19: 9, 0x1A: 13, 0x1B: 7,
        0x1C: 16, 0x1D: 6,
        0x1E: 18, 0x1F: 19, 0x20: 20, 0x21: 21, 0x22: 23, 0x23: 22, 0x24: 26, 0x25: 28,
        0x26: 25, 0x27: 29,
        0x28: 36, 0x29: 53, 0x2A: 51, 0x2B: 48, 0x2C: 49, 0x2D: 27, 0x2E: 24,
        0x2F: 33, 0x30: 30, 0x31: 42, 0x33: 41, 0x34: 39, 0x35: 50, 0x36: 43,
        0x37: 47, 0x38: 44, 0x39: 57,
        0x3A: 122, 0x3B: 120, 0x3C: 99, 0x3D: 118, 0x3E: 96, 0x3F: 97,
        0x40: 98, 0x41: 100, 0x42: 101, 0x43: 109, 0x44: 103, 0x45: 111,
        0x4A: 115, 0x4B: 116, 0x4C: 117, 0x4D: 119, 0x4E: 121,
        0x4F: 124, 0x50: 123, 0x51: 125, 0x52: 126,
        0x6D: 79, // F18
        0xE0: 59, 0xE1: 56, 0xE2: 58, 0xE3: 55,
        0xE4: 62, 0xE5: 60, 0xE6: 61, 0xE7: 54
    ]

    /// ASCII character -> (keyId, shift) for macro typing
    static func spec(forCharacter ch: Character) -> (CGKeyCode, Bool)? {
        let s = String(ch)
        if let lower = s.first, lower.isLetter {
            let isUpper = lower.isUppercase
            if let spec = keyIdToSpec[lower.lowercased()] {
                return (spec.keyCode, isUpper)
            }
        }
        let table: [Character: String] = [
            " ": "space", "\n": "enter", "\t": "tab",
            "0": "0", "1": "1", "2": "2", "3": "3", "4": "4",
            "5": "5", "6": "6", "7": "7", "8": "8", "9": "9",
            "`": "grave", "~": "tilde",
            "!": "exclaim", "@": "at", "#": "hash", "$": "dollar", "%": "percent",
            "^": "caret", "&": "ampersand", "*": "asterisk", "(": "lparen", ")": "rparen",
            "-": "minus", "_": "underscore", "=": "equal", "+": "plus",
            "[": "lbracket", "{": "lbrace", "]": "rbracket", "}": "rbrace",
            "\\": "backslash", "|": "pipe", ";": "semicolon", ":": "colon",
            "'": "quote", "\"": "dquote", ",": "comma", "<": "lt",
            ".": "period", ">": "gt", "/": "slash", "?": "question"
        ]
        if let id = table[ch], let spec = keyIdToSpec[id] {
            return (spec.keyCode, spec.shift)
        }
        return nil
    }
}
