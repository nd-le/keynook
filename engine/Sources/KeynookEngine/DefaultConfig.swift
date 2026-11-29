import Foundation

enum ConfigStore {
    static var configURL: URL {
        let fm = FileManager.default
        let appSupport = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        let dir = appSupport.appendingPathComponent("Keynook", isDirectory: true)
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("keymap.json")
    }

    static func load() -> KeymapConfig {
        let url = configURL
        if let data = try? Data(contentsOf: url),
           let decoded = try? JSONDecoder().decode(KeymapConfig.self, from: data),
           !decoded.layers.isEmpty {
            return decoded
        }

        let starter = defaultStarterConfig()
        save(starter)
        return starter
    }

    static func save(_ config: KeymapConfig) {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        if let data = try? encoder.encode(config) {
            try? data.write(to: configURL, options: .atomic)
        }
    }

    /// Clean open-source starter layout for MacBook keyboards:
    /// - Layer 0 (Main): QWERTY + Esc/Ctrl on Caps Lock + Space/Nav+Mouse + LCmd/Symbols
    /// - Layer 1 (Symbols): Programmer symbols on home & top rows
    /// - Layer 2 (Nav + Mouse): ESDF mouse cursor, W/R scroll, IJKL arrows, Space/LCmd clicks
    /// - Combo: J + K -> Esc
    static func defaultStarterConfig() -> KeymapConfig {
        let allPhysicalIds: [String] = [
            "escape", "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "f10", "f11", "f12",
            "grave", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "minus", "equal", "backspace",
            "tab", "q", "w", "e", "r", "t", "y", "u", "i", "o", "p", "lbracket", "rbracket", "backslash",
            "caps_lock", "a", "s", "d", "f", "g", "h", "j", "k", "l", "semicolon", "quote", "enter",
            "lshift", "z", "x", "c", "v", "b", "n", "m", "comma", "period", "slash", "rshift",
            "fn", "lctrl", "lopt", "lcmd", "space", "rcmd", "ropt", "left", "up", "down", "right"
        ]

        let sage = "#2d4a18"
        let amber = "#6e3414"

        func emptyTransparent() -> [String: KeyBinding] {
            var map: [String: KeyBinding] = [:]
            for id in allPhysicalIds { map[id] = KeyBinding(tap: .transparent) }
            return map
        }

        func cleanBase() -> [String: KeyBinding] {
            var map: [String: KeyBinding] = [:]
            for id in allPhysicalIds {
                switch id {
                case "lshift": map[id] = KeyBinding(tap: .modifier([.lshift]))
                case "rshift": map[id] = KeyBinding(tap: .modifier([.rshift]))
                case "lctrl":  map[id] = KeyBinding(tap: .modifier([.lctrl]))
                case "lopt":   map[id] = KeyBinding(tap: .modifier([.lopt]))
                case "lcmd":   map[id] = KeyBinding(tap: .modifier([.lcmd]))
                case "rcmd":   map[id] = KeyBinding(tap: .modifier([.rcmd]))
                case "ropt":   map[id] = KeyBinding(tap: .modifier([.ropt]))
                case "fn":     map[id] = KeyBinding(tap: .transparent)
                default:       map[id] = KeyBinding(tap: .key(id))
                }
            }
            return map
        }

        // Layer 0: Main
        var main = cleanBase()
        main["caps_lock"] = KeyBinding(tap: .key("escape"), hold: .modifier([.lctrl]), color: sage)
        main["lcmd"] = KeyBinding(tap: .modifier([.lcmd]), hold: .layerMomentary("symbols"))
        main["space"] = KeyBinding(tap: .key("space"), hold: .layerMomentary("nav_mouse"))

        // Layer 1: Symbols
        var sym = emptyTransparent()
        sym["1"] = KeyBinding(tap: .key("exclaim"))
        sym["2"] = KeyBinding(tap: .key("at"))
        sym["3"] = KeyBinding(tap: .key("hash"))
        sym["4"] = KeyBinding(tap: .key("dollar"))
        sym["5"] = KeyBinding(tap: .key("percent"))
        sym["6"] = KeyBinding(tap: .key("caret"))
        sym["7"] = KeyBinding(tap: .key("ampersand"))
        sym["8"] = KeyBinding(tap: .key("asterisk"))
        sym["9"] = KeyBinding(tap: .key("lparen"))
        sym["0"] = KeyBinding(tap: .key("rparen"))
        sym["q"] = KeyBinding(tap: .key("grave"))
        sym["w"] = KeyBinding(tap: .key("lbracket"))
        sym["e"] = KeyBinding(tap: .key("rbracket"))
        sym["r"] = KeyBinding(tap: .key("lparen"))
        sym["t"] = KeyBinding(tap: .key("rparen"))
        sym["a"] = KeyBinding(tap: .key("tilde"))
        sym["s"] = KeyBinding(tap: .key("dquote"))
        sym["d"] = KeyBinding(tap: .key("equal"))
        sym["f"] = KeyBinding(tap: .key("lbrace"))
        sym["g"] = KeyBinding(tap: .key("rbrace"))
        sym["h"] = KeyBinding(tap: .key("dollar"))
        sym["j"] = KeyBinding(tap: .key("underscore"))
        sym["k"] = KeyBinding(tap: .key("langle"))
        sym["l"] = KeyBinding(tap: .key("rangle"))
        sym["semicolon"] = KeyBinding(tap: .key("colon"))
        sym["backslash"] = KeyBinding(tap: .key("pipe"))

        // Layer 2: Nav + Mouse
        var nav = emptyTransparent()
        nav["e"] = KeyBinding(tap: .mouse(.moveUp))
        nav["s"] = KeyBinding(tap: .mouse(.moveLeft))
        nav["d"] = KeyBinding(tap: .mouse(.moveDown))
        nav["f"] = KeyBinding(tap: .mouse(.moveRight))
        nav["w"] = KeyBinding(tap: .mouse(.scrollUp), label: "Wheel Up")
        nav["r"] = KeyBinding(tap: .mouse(.scrollDown), label: "Wheel Down")
        nav["c"] = KeyBinding(tap: .mouse(.middleClick))
        nav["space"] = KeyBinding(tap: .mouse(.leftClick))
        nav["lcmd"] = KeyBinding(tap: .mouse(.rightClick))
        nav["i"] = KeyBinding(tap: .key("up"))
        nav["j"] = KeyBinding(tap: .key("left"))
        nav["k"] = KeyBinding(tap: .key("down"))
        nav["l"] = KeyBinding(tap: .key("right"))
        nav["y"] = KeyBinding(tap: .key("escape"))
        nav["u"] = KeyBinding(tap: .key("home"))
        nav["o"] = KeyBinding(tap: .key("end"))
        nav["z"] = KeyBinding(tap: .key("tab", mods: [.lctrl, .lshift]), label: "Prev Tab", color: amber)
        nav["x"] = KeyBinding(tap: .key("tab", mods: [.lctrl]), label: "Next Tab", color: amber)

        let combos: [ComboConfig] = [
            ComboConfig(id: "combo_jk_esc", name: "J + K → Esc", keys: ["j", "k"], action: .key("escape"), layerIds: ["main"], timeoutMs: 45, enabled: true)
        ]

        return KeymapConfig(
            version: 1,
            name: "Cozy Starter",
            layers: [
                LayerConfig(id: "main", name: "Main", color: "#42a5f5", keys: main),
                LayerConfig(id: "symbols", name: "Symbols", color: "#ab47bc", keys: sym),
                LayerConfig(id: "nav_mouse", name: "Nav+Mouse", color: "#26a69a", keys: nav),
            ],
            combos: combos,
            settings: EngineSettings(
                tappingTermMs: 130,
                quickTapTermMs: 130,
                flowTapTermMs: 100,
                holdFlavor: .tapPreferred,
                comboTermMs: 45,
                builtInKeyboardOnly: true,
                showLayerHud: false,
                remapCapsLockHid: true,
                mouse: MouseSettings(
                    baseSpeed: 240,
                    maxSpeed: 1300,
                    accelTimeMs: 380,
                    scrollSpeed: 1800,
                    slowMultiplier: 0.28,
                    fastMultiplier: 2.1
                )
            )
        )
    }
}
