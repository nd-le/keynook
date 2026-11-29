import Foundation

// MARK: - Top-Level Keymap Configuration (Shared JSON Schema with Keynook UI)

struct KeymapConfig: Codable, Equatable {
    var version: Int
    var name: String
    var layers: [LayerConfig]
    var combos: [ComboConfig]
    var settings: EngineSettings
}

struct LayerConfig: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    var color: String
    /// Map from physical key id (e.g. "a", "space", "caps_lock", "lcmd") -> KeyBinding
    var keys: [String: KeyBinding]
}

struct KeyBinding: Codable, Equatable {
    var tap: KeyAction
    var hold: KeyAction?
    var label: String?
    var color: String?
    var tappingTermMs: Int?
    var holdFlavor: HoldFlavor?
}

enum HoldFlavor: String, Codable, Equatable {
    case balanced = "balanced"
    case holdOnOtherKey = "hold_on_other_key"
    case tapPreferred = "tap_preferred"
}

enum ModifierName: String, Codable, Equatable, Hashable {
    case lcmd, rcmd, lopt, ropt, lctrl, rctrl, lshift, rshift
    case hyper, meh
}

enum MouseActionKind: String, Codable, Equatable {
    case moveUp = "move_up"
    case moveDown = "move_down"
    case moveLeft = "move_left"
    case moveRight = "move_right"
    case leftClick = "left_click"
    case rightClick = "right_click"
    case middleClick = "middle_click"
    case scrollUp = "scroll_up"
    case scrollDown = "scroll_down"
    case scrollLeft = "scroll_left"
    case scrollRight = "scroll_right"
    case speedSlow = "speed_slow"
    case speedFast = "speed_fast"
}

enum MediaActionKind: String, Codable, Equatable {
    case playPause = "play_pause"
    case nextTrack = "next_track"
    case prevTrack = "prev_track"
    case volumeUp = "volume_up"
    case volumeDown = "volume_down"
    case mute = "mute"
    case brightnessUp = "brightness_up"
    case brightnessDown = "brightness_down"
    case missionControl = "mission_control"
    case spotlight = "spotlight"
}

enum KeyActionType: String, Codable, Equatable {
    case key = "key"
    case transparent = "transparent"
    case none = "none"
    case modifier = "modifier"
    case oneShotMod = "one_shot_mod"
    case capsWord = "caps_word"
    case layerMomentary = "layer_momentary"
    case layerToggle = "layer_toggle"
    case layerSwitch = "layer_switch"
    case layerOneShot = "layer_one_shot"
    case mouse = "mouse"
    case media = "media"
    case macro = "macro"
}

struct KeyAction: Codable, Equatable {
    var type: KeyActionType
    /// Key identifier for `.key` (e.g. "a", "escape", "lbrace", "f12")
    var key: String?
    /// Modifiers applied along with `.key` (or list of modifiers for `.modifier` / `.oneShotMod`)
    var modifiers: [ModifierName]?
    /// Target layer ID for layer actions
    var layerId: String?
    /// Mouse action for `.mouse`
    var mouse: MouseActionKind?
    /// Media/system action for `.media`
    var media: MediaActionKind?
    /// Text string to type for `.macro`
    var macroText: String?
    /// Key sequence steps for `.macro` (e.g. ["escape", "9", "j"] or ["c", "i", "b"])
    var macroSteps: [String]?
    /// Delay between macro steps in milliseconds
    var macroDelayMs: Int?

    static func key(_ code: String, mods: [ModifierName]? = nil) -> KeyAction {
        KeyAction(type: .key, key: code, modifiers: mods)
    }

    static var transparent: KeyAction {
        KeyAction(type: .transparent)
    }

    static var none: KeyAction {
        KeyAction(type: .none)
    }

    static var capsWord: KeyAction {
        KeyAction(type: .capsWord)
    }

    static func modifier(_ mods: [ModifierName]) -> KeyAction {
        KeyAction(type: .modifier, modifiers: mods)
    }

    static func oneShotMod(_ mods: [ModifierName]) -> KeyAction {
        KeyAction(type: .oneShotMod, modifiers: mods)
    }

    static func layerMomentary(_ layerId: String) -> KeyAction {
        KeyAction(type: .layerMomentary, layerId: layerId)
    }

    static func layerToggle(_ layerId: String) -> KeyAction {
        KeyAction(type: .layerToggle, layerId: layerId)
    }

    static func layerSwitch(_ layerId: String) -> KeyAction {
        KeyAction(type: .layerSwitch, layerId: layerId)
    }

    static func layerOneShot(_ layerId: String) -> KeyAction {
        KeyAction(type: .layerOneShot, layerId: layerId)
    }

    static func mouse(_ kind: MouseActionKind) -> KeyAction {
        KeyAction(type: .mouse, mouse: kind)
    }

    static func media(_ kind: MediaActionKind) -> KeyAction {
        KeyAction(type: .media, media: kind)
    }

    static func macro(_ text: String) -> KeyAction {
        KeyAction(type: .macro, macroText: text)
    }

    static func macroSequence(_ steps: [String], delayMs: Int = 10) -> KeyAction {
        KeyAction(type: .macro, macroSteps: steps, macroDelayMs: delayMs)
    }
}

struct ComboConfig: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    /// Physical key IDs that form the chord (e.g. ["j", "k"])
    var keys: [String]
    var action: KeyAction
    /// Empty or nil means active on all layers
    var layerIds: [String]?
    var timeoutMs: Int?
    var enabled: Bool
}

struct MouseSettings: Codable, Equatable {
    var baseSpeed: Double
    var maxSpeed: Double
    var accelTimeMs: Int
    var scrollSpeed: Double
    var slowMultiplier: Double
    var fastMultiplier: Double
}

struct TrackpadSettings: Codable, Equatable {
    var enabled: Bool
    var leftZoneLayerId: String?
    var rightZoneLayerId: String?
    /// Top percentage of trackpad height that acts as thumb zones (e.g. 28 = top 28%)
    var zoneTopPercent: Double
    /// Normalized finger slide distance (0.0–1.0) before cancelling thumb zone & resuming mouse
    var moveCancelThreshold: Double
    /// Contact size threshold above which a touch is rejected as a palm brush
    var palmSizeThreshold: Double

    static let `default` = TrackpadSettings(
        enabled: false,
        leftZoneLayerId: nil,
        rightZoneLayerId: nil,
        zoneTopPercent: 28,
        moveCancelThreshold: 0.065,
        palmSizeThreshold: 5.0
    )
}

struct EngineSettings: Codable, Equatable {
    var tappingTermMs: Int
    var quickTapTermMs: Int
    var flowTapTermMs: Int?
    var holdFlavor: HoldFlavor
    var comboTermMs: Int
    var builtInKeyboardOnly: Bool
    var showLayerHud: Bool
    var remapCapsLockHid: Bool
    var mouse: MouseSettings
    var trackpad: TrackpadSettings?
}

// MARK: - Live Telemetry & Status Models

struct ConnectedKeyboard: Codable, Equatable {
    var id: String
    var product: String
    var vendorId: Int
    var productId: Int
    var transport: String
    var isBuiltIn: Bool
}

struct EngineStatus: Codable {
    var enabled: Bool
    var accessibilityGranted: Bool
    var eventTapActive: Bool
    var activeLayerId: String
    var activeLayerName: String
    var activeLayerColor: String
    var activeLayerStack: [String]
    var keyboards: [ConnectedKeyboard]
    var builtInKeyboardOnly: Bool
    var configName: String
    var port: Int
}

struct TelemetryEvent: Codable {
    var kind: String // "key", "layer", "combo", "status", "trackpad"
    var keyId: String?
    var pressed: Bool?
    var actionLabel: String?
    var layerId: String?
    var layerName: String?
    var layerColor: String?
    var layerStack: [String]?
    var comboName: String?
    var enabled: Bool?
    var trackpadX: Double?
    var trackpadY: Double?
    var trackpadSize: Double?
    var trackpadZone: String?
    var trackpadTouching: Bool?
    var timestamp: Double
}
