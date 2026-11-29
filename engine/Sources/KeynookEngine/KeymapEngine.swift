import Foundation
import CoreGraphics
import AppKit

/// Protocol implemented by EventTapManager to emit synthetic OS keyboard/media/system events.
protocol OutputEmitter: AnyObject {
    func emitKey(keyCode: CGKeyCode, down: Bool, flags: CGEventFlags, isAutorepeat: Bool)
    func emitModifierFlagsChanged(keyCode: CGKeyCode, flags: CGEventFlags)
    func emitMediaKey(_ kind: MediaActionKind, down: Bool)
}

/// Core QMK-style keymap engine.
/// Must be accessed on the main thread (same run loop as CGEventTap).
final class KeymapEngine {
    private(set) var config: KeymapConfig
    private(set) var enabled: Bool = true

    weak var emitter: OutputEmitter?
    let mouseController: MouseController
    let layerHud: LayerHUD

    var onTelemetry: ((TelemetryEvent) -> Void)?
    var onEnabledChanged: ((Bool) -> Void)?
    var onActiveLayerChanged: ((LayerConfig, [String]) -> Void)?

    // MARK: - Layer State
    private var baseLayerId: String
    private var toggledLayers: [String] = []     // ordered stack of TG layers
    private var momentaryLayers: [(ownerKey: String, layerId: String)] = []
    private var oneShotLayerId: String? = nil

    // MARK: - Virtual Modifier & Caps Word State
    private var activeModifierCounts: [ModifierName: Int] = [:]
    private var oneShotModifiers: Set<ModifierName> = []
    /// Tracks which OSM keys are currently physically held down (ownerKey -> (mods, consumedWhileHeld))
    private var heldOneShotKeys: [String: (mods: [ModifierName], usedWhileHeld: Bool)] = [:]
    private var capsWordActive: Bool = false

    private static let capsWordAlphaKeys: Set<String> = Set("abcdefghijklmnopqrstuvwxyz".map { String($0) })
    private static let capsWordContinueKeys: Set<String> = Set([
        "0", "1", "2", "3", "4", "5", "6", "7", "8", "9",
        "minus", "underscore", "backspace", "delete"
    ])

    // MARK: - Active Physical Key Tracking
    private enum ResolvedBinding {
        case tap(KeyAction)
        case hold(KeyAction)
        case combo(ComboConfig)
    }

    private struct ActiveKey {
        let physicalKeyId: String
        let binding: KeyBinding
        let resolved: ResolvedBinding
    }

    private var activeKeys: [String: ActiveKey] = [:]
    private var passThroughKeysDown: Set<String> = []
    private var physicalKeysDown: Set<String> = []
    private var lastTapReleaseTime: [String: CFAbsoluteTime] = [:]
    private var lastFlowTapKeyTime: CFAbsoluteTime = 0

    /// Keys eligible for QMK Flow Tap (matches QMK default `is_flow_tap_key`):
    /// typing keys (A-Z, 0-9, space, punctuation) bypass tap-hold when pressed within FLOW_TAP_TERM
    /// of the previous typing key, while dedicated thumb/modifier keys (lcmd/rcmd/lopt) still hold immediately.
    private static let flowTapKeys: Set<String> = [
        "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m",
        "n", "o", "p", "q", "r", "s", "t", "u", "v", "w", "x", "y", "z",
        "0", "1", "2", "3", "4", "5", "6", "7", "8", "9",
        "space", "comma", "period", "slash", "semicolon", "quote",
        "minus", "equal", "lbracket", "rbracket", "backslash", "grave"
    ]

    // MARK: - Tap-Hold Pending State
    private struct QueuedEvent {
        let keyId: String
        let down: Bool
        let timestamp: CFAbsoluteTime
    }

    private struct PendingTapHold {
        let keyId: String
        let binding: KeyBinding
        let pressTime: CFAbsoluteTime
        let flavor: HoldFlavor
        let tappingTermMs: Int
        let timerWorkItem: DispatchWorkItem
        var queuedEvents: [QueuedEvent] = []
    }

    private var pendingHold: PendingTapHold? = nil

    // MARK: - Combo Pending & Active State
    private struct PendingComboEntry {
        let keyId: String
        let timestamp: CFAbsoluteTime
    }

    private var pendingComboKeys: [PendingComboEntry] = []
    private var comboTimer: DispatchWorkItem? = nil
    private var activeCombos: [String: (combo: ComboConfig, heldKeys: Set<String>)] = [:]

    // MARK: - Init
    init(config: KeymapConfig, mouseController: MouseController, layerHud: LayerHUD) {
        self.config = config
        self.baseLayerId = config.layers.first?.id ?? "base"
        self.mouseController = mouseController
        self.layerHud = layerHud
        self.mouseController.updateSettings(config.settings.mouse)
        self.layerHud.setEnabled(config.settings.showLayerHud)
    }

    // MARK: - Public Controls

    func updateConfig(_ newConfig: KeymapConfig) {
        releaseAllActiveState()
        self.config = newConfig
        self.baseLayerId = newConfig.layers.first?.id ?? "base"
        self.toggledLayers.removeAll()
        self.momentaryLayers.removeAll()
        self.oneShotLayerId = nil
        self.capsWordActive = false
        self.mouseController.updateSettings(newConfig.settings.mouse)
        self.layerHud.setEnabled(newConfig.settings.showLayerHud)
        notifyLayerChanged()
    }

    func setEnabled(_ isEnabled: Bool) {
        if self.enabled == isEnabled { return }
        if !isEnabled {
            releaseAllActiveState()
        }
        self.enabled = isEnabled
        onEnabledChanged?(isEnabled)
        emitTelemetry(TelemetryEvent(
            kind: "status",
            enabled: isEnabled,
            timestamp: Date().timeIntervalSince1970
        ))
    }

    func currentActiveLayer() -> LayerConfig {
        let stack = activeLayerStack()
        for id in stack.reversed() {
            if let layer = config.layers.first(where: { $0.id == id }) {
                return layer
            }
        }
        return config.layers.first ?? LayerConfig(id: "base", name: "Base", color: "#6366f1", keys: [:])
    }

    func activeLayerStack() -> [String] {
        var stack: [String] = [baseLayerId]
        for id in toggledLayers where !stack.contains(id) {
            stack.append(id)
        }
        for item in momentaryLayers where !stack.contains(item.layerId) {
            stack.append(item.layerId)
        }
        if let osl = oneShotLayerId, !stack.contains(osl) {
            stack.append(osl)
        }
        return stack
    }

    func setExternalMomentaryLayer(ownerKey: String, layerId: String?) {
        let had = momentaryLayers.contains { $0.ownerKey == ownerKey }
        momentaryLayers.removeAll { $0.ownerKey == ownerKey }
        if let lid = layerId, config.layers.contains(where: { $0.id == lid }) {
            momentaryLayers.append((ownerKey: ownerKey, layerId: lid))
            notifyLayerChanged()
        } else if had {
            notifyLayerChanged()
        }
    }

    func releaseAllActiveState() {
        comboTimer?.cancel()
        comboTimer = nil
        pendingComboKeys.removeAll()

        pendingHold?.timerWorkItem.cancel()
        pendingHold = nil

        for (_, active) in activeKeys {
            switch active.resolved {
            case .tap(let action), .hold(let action):
                deactivateAction(action, ownerKey: active.physicalKeyId)
            case .combo:
                break
            }
        }
        activeKeys.removeAll()
        passThroughKeysDown.removeAll()

        for (_, entry) in activeCombos {
            deactivateAction(entry.combo.action, ownerKey: "combo:\(entry.combo.id)")
        }
        activeCombos.removeAll()

        physicalKeysDown.removeAll()
        oneShotModifiers.removeAll()
        heldOneShotKeys.removeAll()
        oneShotLayerId = nil
        momentaryLayers.removeAll()
        capsWordActive = false

        if !activeModifierCounts.isEmpty {
            activeModifierCounts.removeAll()
            emitter?.emitModifierFlagsChanged(keyCode: 56, flags: [])
        }
        mouseController.releaseAll()
        notifyLayerChanged()
    }

    // MARK: - Main Input Entry Point

    func handlePhysicalKey(keyId: String, down: Bool, isAutorepeat: Bool) -> Bool {
        guard enabled else { return false }

        // Panic Chord: Left Shift + Right Shift + Escape
        if down {
            physicalKeysDown.insert(keyId)
            if physicalKeysDown.contains("lshift") && physicalKeysDown.contains("rshift") && physicalKeysDown.contains("escape") {
                fputs("[Keynook] Emergency Panic Chord triggered (LShift+RShift+Esc) — pausing remapper.\n", stderr)
                setEnabled(false)
                return true
            }
        } else {
            physicalKeysDown.remove(keyId)
        }

        if !isAutorepeat {
            emitTelemetry(TelemetryEvent(
                kind: "key",
                keyId: keyId,
                pressed: down,
                timestamp: Date().timeIntervalSince1970
            ))
        }

        if isAutorepeat {
            if passThroughKeysDown.contains(keyId) {
                return false
            }
            if pendingHold != nil || !pendingComboKeys.isEmpty {
                return true
            }
            if let active = activeKeys[keyId] {
                switch active.resolved {
                case .tap(let action), .hold(let action):
                    if action.type == .key, let targetKey = action.key, let spec = KeyCodes.keyIdToSpec[targetKey], !spec.isModifier {
                        let cwShift = capsWordActive && Self.capsWordAlphaKeys.contains(targetKey)
                        let flags = currentCombinedFlags(extraMods: action.modifiers, forceShift: spec.shift || cwShift)
                        emitter?.emitKey(keyCode: spec.keyCode, down: true, flags: flags, isAutorepeat: true)
                    }
                    return true
                case .combo:
                    return true
                }
            }
            return true
        }

        // 0. Zero-latency native pass-through fast path for unremapped normal keys.
        // Avoids swallowing + re-posting synthetic CGEvents through WindowServer on plain typing!
        if !down, passThroughKeysDown.remove(keyId) != nil {
            return false
        }
        if down && canPassThroughDirectly(keyId: keyId) {
            if Self.flowTapKeys.contains(keyId) {
                lastFlowTapKeyTime = CFAbsoluteTimeGetCurrent()
            }
            passThroughKeysDown.insert(keyId)
            return false
        }

        // 1. Check if releasing a key belonging to an active combo
        if !down {
            for (comboId, entry) in activeCombos {
                if entry.heldKeys.contains(keyId) {
                    var remaining = entry.heldKeys
                    remaining.remove(keyId)
                    if remaining.isEmpty {
                        activeCombos.removeValue(forKey: comboId)
                        deactivateAction(entry.combo.action, ownerKey: "combo:\(comboId)")
                    } else {
                        activeCombos[comboId] = (entry.combo, remaining)
                    }
                    return true
                }
            }
        }

        // 1.5 Resolve holdOnOtherKey before combo lookup so layer-scoped combos match the active target layer
        if down, let pending = pendingHold, pending.flavor == .holdOnOtherKey, keyId != pending.keyId {
            resolvePendingTapHold(asHold: true)
        }

        // 2. Combo stage
        if processComboStage(keyId: keyId, down: down) {
            return true
        }

        // 3. Tap-Hold / Layer stage
        processKeyEvent(keyId: keyId, down: down, timestamp: CFAbsoluteTimeGetCurrent())
        return true
    }

    /// Returns true when a physical keyDown on the base layer can bypass synthetic CGEvent
    /// re-posting altogether and pass straight through the kernel at zero latency.
    private func canPassThroughDirectly(keyId: String) -> Bool {
        guard pendingHold == nil,
              pendingComboKeys.isEmpty,
              activeCombos.isEmpty,
              activeModifierCounts.isEmpty,
              oneShotModifiers.isEmpty,
              heldOneShotKeys.isEmpty,
              !capsWordActive,
              toggledLayers.isEmpty,
              momentaryLayers.isEmpty,
              oneShotLayerId == nil else {
            return false
        }

        guard let spec = KeyCodes.keyIdToSpec[keyId], !spec.isModifier, !spec.shift else {
            return false
        }

        // Must enter combo stage if this key participates in any enabled base-layer combo
        for combo in config.combos where combo.enabled && combo.keys.count >= 2 {
            if let scopes = combo.layerIds, !scopes.isEmpty, !scopes.contains(baseLayerId) {
                continue
            }
            if combo.keys.contains(keyId) {
                return false
            }
        }

        guard let baseLayer = config.layers.first else { return true }
        guard let binding = baseLayer.keys[keyId] else { return true }

        if let hold = binding.hold, hold.type != .none && hold.type != .transparent {
            return false
        }
        guard binding.tap.type == .key,
              binding.tap.key == keyId,
              (binding.tap.modifiers?.isEmpty ?? true) else {
            return false
        }
        return true
    }

    // MARK: - Combo State Machine

    private func eligibleCombosForCurrentLayer() -> [ComboConfig] {
        let activeLayer = currentActiveLayer().id
        return config.combos.filter { combo in
            guard combo.enabled, combo.keys.count >= 2 else { return false }
            if let scopes = combo.layerIds, !scopes.isEmpty {
                return scopes.contains(activeLayer)
            }
            return true
        }
    }

    private func processComboStage(keyId: String, down: Bool) -> Bool {
        let eligible = eligibleCombosForCurrentLayer()

        if down {
            if pendingComboKeys.isEmpty {
                let matching = eligible.filter { $0.keys.contains(keyId) }
                if matching.isEmpty { return false }
                pendingComboKeys.append(PendingComboEntry(keyId: keyId, timestamp: CFAbsoluteTimeGetCurrent()))
                let timeoutMs = matching.compactMap { $0.timeoutMs }.min() ?? config.settings.comboTermMs
                scheduleComboTimer(ms: timeoutMs)
                return true
            } else {
                if pendingComboKeys.contains(where: { $0.keyId == keyId }) { return true }
                let candidateSet = Set(pendingComboKeys.map { $0.keyId } + [keyId])
                let supersetCombos = eligible.filter { candidateSet.isSubset(of: Set($0.keys)) }

                if supersetCombos.isEmpty {
                    flushPendingComboKeys()
                    if eligible.contains(where: { $0.keys.contains(keyId) }) {
                        pendingComboKeys.append(PendingComboEntry(keyId: keyId, timestamp: CFAbsoluteTimeGetCurrent()))
                        scheduleComboTimer(ms: config.settings.comboTermMs)
                        return true
                    }
                    return false
                }

                pendingComboKeys.append(PendingComboEntry(keyId: keyId, timestamp: CFAbsoluteTimeGetCurrent()))

                let exactMatches = supersetCombos.filter { Set($0.keys) == candidateSet }
                let hasLongerSuperset = supersetCombos.contains { $0.keys.count > candidateSet.count }

                if let matched = exactMatches.first, !hasLongerSuperset {
                    fireCombo(matched, triggerKeys: candidateSet)
                }
                return true
            }
        } else {
            if pendingComboKeys.contains(where: { $0.keyId == keyId }) {
                let currentSet = Set(pendingComboKeys.map { $0.keyId })
                if let exact = eligible.first(where: { Set($0.keys) == currentSet }) {
                    var remaining = currentSet
                    remaining.remove(keyId)
                    fireCombo(exact, triggerKeys: currentSet)
                    if remaining.isEmpty {
                        activeCombos.removeValue(forKey: exact.id)
                        deactivateAction(exact.action, ownerKey: "combo:\(exact.id)")
                    } else {
                        activeCombos[exact.id] = (exact, remaining)
                    }
                    return true
                }

                flushPendingComboKeys()
                processKeyEvent(keyId: keyId, down: false, timestamp: CFAbsoluteTimeGetCurrent())
                return true
            }
            return false
        }
    }

    private func scheduleComboTimer(ms: Int) {
        comboTimer?.cancel()
        let work = DispatchWorkItem { [weak self] in
            self?.handleComboTimeout()
        }
        comboTimer = work
        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(max(10, ms)), execute: work)
    }

    private func handleComboTimeout() {
        comboTimer = nil
        guard !pendingComboKeys.isEmpty else { return }

        let currentSet = Set(pendingComboKeys.map { $0.keyId })
        let eligible = eligibleCombosForCurrentLayer()
        if let exact = eligible.first(where: { Set($0.keys) == currentSet }) {
            fireCombo(exact, triggerKeys: currentSet)
        } else {
            flushPendingComboKeys()
        }
    }

    private func fireCombo(_ combo: ComboConfig, triggerKeys: Set<String>) {
        comboTimer?.cancel()
        comboTimer = nil
        pendingComboKeys.removeAll()

        if let pending = pendingHold, pending.flavor == .holdOnOtherKey {
            resolvePendingTapHold(asHold: true)
        }

        activeCombos[combo.id] = (combo, triggerKeys)
        activateAction(combo.action, ownerKey: "combo:\(combo.id)", isTap: true)

        emitTelemetry(TelemetryEvent(
            kind: "combo",
            actionLabel: combo.name,
            comboName: combo.name,
            timestamp: Date().timeIntervalSince1970
        ))
    }

    private func flushPendingComboKeys() {
        comboTimer?.cancel()
        comboTimer = nil
        let entries = pendingComboKeys
        pendingComboKeys.removeAll()
        for entry in entries {
            processKeyEvent(keyId: entry.keyId, down: true, timestamp: entry.timestamp)
        }
    }

    // MARK: - Tap-Hold & Layer Execution Stage

    private func processKeyEvent(keyId: String, down: Bool, timestamp: CFAbsoluteTime) {
        if var pending = pendingHold {
            if keyId == pending.keyId {
                if !down {
                    resolvePendingTapHold(asHold: false)
                }
                return
            } else {
                switch pending.flavor {
                case .holdOnOtherKey:
                    if down {
                        resolvePendingTapHold(asHold: true)
                        processKeyEvent(keyId: keyId, down: down, timestamp: timestamp)
                        return
                    } else {
                        processKeyUpDirect(keyId: keyId)
                        return
                    }
                case .balanced:
                    if down {
                        pending.queuedEvents.append(QueuedEvent(keyId: keyId, down: true, timestamp: timestamp))
                        pendingHold = pending
                        return
                    } else {
                        if pending.queuedEvents.contains(where: { $0.keyId == keyId && $0.down }) {
                            pending.queuedEvents.append(QueuedEvent(keyId: keyId, down: false, timestamp: timestamp))
                            pendingHold = pending
                            resolvePendingTapHold(asHold: true)
                            return
                        } else {
                            processKeyUpDirect(keyId: keyId)
                            return
                        }
                    }
                case .tapPreferred:
                    if down {
                        pending.queuedEvents.append(QueuedEvent(keyId: keyId, down: true, timestamp: timestamp))
                        pendingHold = pending
                        return
                    } else {
                        if pending.queuedEvents.contains(where: { $0.keyId == keyId && $0.down }) {
                            pending.queuedEvents.append(QueuedEvent(keyId: keyId, down: false, timestamp: timestamp))
                            pendingHold = pending
                            return
                        } else {
                            processKeyUpDirect(keyId: keyId)
                            return
                        }
                    }
                }
            }
        }

        if down {
            processKeyDownDirect(keyId: keyId, timestamp: timestamp)
        } else {
            processKeyUpDirect(keyId: keyId)
        }
    }

    private func processKeyDownDirect(keyId: String, timestamp: CFAbsoluteTime) {
        // Guard against duplicate keyDown overwriting an active key (which would leak mouse buttons / modifiers)
        if let existing = activeKeys.removeValue(forKey: keyId) {
            switch existing.resolved {
            case .tap(let a), .hold(let a):
                deactivateAction(a, ownerKey: keyId)
            case .combo:
                break
            }
        }

        let binding = resolveBinding(forPhysicalKey: keyId)
        let isFlowTapEligible = Self.flowTapKeys.contains(keyId) && binding.tap.type == .key
        let flowTapMs = config.settings.flowTapTermMs ?? 100
        let withinFlowTap = isFlowTapEligible
            && flowTapMs > 0
            && lastFlowTapKeyTime > 0
            && (timestamp - lastFlowTapKeyTime) * 1000.0 <= Double(flowTapMs)

        if Self.flowTapKeys.contains(keyId) {
            lastFlowTapKeyTime = timestamp
        }

        if let holdAction = binding.hold, holdAction.type != .none && holdAction.type != .transparent {
            // 1. QMK Flow Tap (FLOW_TAP_TERM): bypass tap-hold immediately on keyDown while actively typing!
            if withinFlowTap {
                activeKeys[keyId] = ActiveKey(physicalKeyId: keyId, binding: binding, resolved: .tap(binding.tap))
                activateAction(binding.tap, ownerKey: keyId, isTap: true)
                return
            }

            // 2. QMK Quick-Tap: rapid double-tap repeats the tap key instead of holding
            if config.settings.quickTapTermMs > 0,
               let lastRelease = lastTapReleaseTime[keyId],
               (timestamp - lastRelease) * 1000.0 <= Double(config.settings.quickTapTermMs) {
                lastTapReleaseTime.removeValue(forKey: keyId)
                activeKeys[keyId] = ActiveKey(physicalKeyId: keyId, binding: binding, resolved: .tap(binding.tap))
                activateAction(binding.tap, ownerKey: keyId, isTap: true)
                return
            }

            let termMs = binding.tappingTermMs ?? config.settings.tappingTermMs
            let flavor = binding.holdFlavor ?? config.settings.holdFlavor

            let work = DispatchWorkItem { [weak self] in
                self?.resolvePendingTapHold(asHold: true)
            }
            pendingHold = PendingTapHold(
                keyId: keyId,
                binding: binding,
                pressTime: timestamp,
                flavor: flavor,
                tappingTermMs: termMs,
                timerWorkItem: work,
                queuedEvents: []
            )
            DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(max(30, termMs)), execute: work)
            return
        }

        activeKeys[keyId] = ActiveKey(physicalKeyId: keyId, binding: binding, resolved: .tap(binding.tap))
        activateAction(binding.tap, ownerKey: keyId, isTap: true)
    }

    private func processKeyUpDirect(keyId: String) {
        guard let active = activeKeys.removeValue(forKey: keyId) else { return }
        switch active.resolved {
        case .tap(let action):
            deactivateAction(action, ownerKey: keyId)
            if active.binding.hold != nil {
                lastTapReleaseTime[keyId] = CFAbsoluteTimeGetCurrent()
            }
        case .hold(let action):
            deactivateAction(action, ownerKey: keyId)
        case .combo:
            break
        }
    }

    private func resolvePendingTapHold(asHold: Bool) {
        guard let pending = pendingHold else { return }
        pending.timerWorkItem.cancel()
        pendingHold = nil

        if asHold, let holdAction = pending.binding.hold {
            activeKeys[pending.keyId] = ActiveKey(
                physicalKeyId: pending.keyId,
                binding: pending.binding,
                resolved: .hold(holdAction)
            )
            activateAction(holdAction, ownerKey: pending.keyId, isTap: false)
        } else {
            activateAction(pending.binding.tap, ownerKey: pending.keyId, isTap: true)
            deactivateAction(pending.binding.tap, ownerKey: pending.keyId)
            lastTapReleaseTime[pending.keyId] = CFAbsoluteTimeGetCurrent()
        }

        for ev in pending.queuedEvents {
            processKeyEvent(keyId: ev.keyId, down: ev.down, timestamp: ev.timestamp)
        }
    }

    // MARK: - Layer Resolution

    private func resolveBinding(forPhysicalKey keyId: String) -> KeyBinding {
        let stack = activeLayerStack()
        for layerId in stack.reversed() {
            guard let layer = config.layers.first(where: { $0.id == layerId }) else { continue }
            if let binding = layer.keys[keyId] {
                if binding.tap.type == .transparent && binding.hold == nil {
                    continue
                }
                return binding
            }
        }
        return KeyBinding(tap: .key(keyId))
    }

    // MARK: - Action Execution (Activate / Deactivate)

    private func activateAction(_ action: KeyAction, ownerKey: String, isTap: Bool) {
        var shouldConsumeOneShot = false

        switch action.type {
        case .none, .transparent:
            break

        case .capsWord:
            capsWordActive.toggle()

        case .key:
            shouldConsumeOneShot = true
            if let targetKey = action.key, let spec = KeyCodes.keyIdToSpec[targetKey] {
                if spec.isModifier {
                    if let mod = modifierName(fromKeyId: targetKey) {
                        pressVirtualModifiers([mod])
                    }
                    shouldConsumeOneShot = false
                } else {
                    // Handle Caps Word state (QMK-compatible: shifts letters & '-', disables on word break)
                    var cwForceShift = false
                    if capsWordActive {
                        if Self.capsWordAlphaKeys.contains(targetKey) {
                            cwForceShift = true
                        } else if targetKey == "minus" {
                            cwForceShift = true // '-' becomes '_' inside Caps Word
                        } else if !Self.capsWordContinueKeys.contains(targetKey) {
                            capsWordActive = false
                        }
                    }

                    let flags = currentCombinedFlags(extraMods: action.modifiers, forceShift: spec.shift || cwForceShift)
                    emitter?.emitKey(keyCode: spec.keyCode, down: true, flags: flags, isAutorepeat: false)
                }
            }

        case .modifier:
            if let mods = action.modifiers {
                pressVirtualModifiers(mods)
            }

        case .oneShotMod:
            if let mods = action.modifiers {
                // QMK OSM behavior: acts as held modifier while held down;
                // if released without another key pressed, stays armed as one-shot for next keypress!
                pressVirtualModifiers(mods)
                heldOneShotKeys[ownerKey] = (mods: mods, usedWhileHeld: false)
            }

        case .layerMomentary:
            if let target = action.layerId, config.layers.contains(where: { $0.id == target }) {
                momentaryLayers.removeAll { $0.ownerKey == ownerKey }
                momentaryLayers.append((ownerKey: ownerKey, layerId: target))
                notifyLayerChanged()
            }

        case .layerToggle:
            if let target = action.layerId, config.layers.contains(where: { $0.id == target }) {
                if let idx = toggledLayers.firstIndex(of: target) {
                    toggledLayers.remove(at: idx)
                } else if target != baseLayerId {
                    toggledLayers.append(target)
                }
                notifyLayerChanged()
            }

        case .layerSwitch:
            if let target = action.layerId, config.layers.contains(where: { $0.id == target }) {
                toggledLayers.removeAll()
                oneShotLayerId = nil
                if target != baseLayerId {
                    toggledLayers.append(target)
                }
                notifyLayerChanged()
            }

        case .layerOneShot:
            if let target = action.layerId, config.layers.contains(where: { $0.id == target }) {
                oneShotLayerId = target
                notifyLayerChanged()
            }

        case .mouse:
            if let kind = action.mouse {
                if kind == .leftClick || kind == .rightClick || kind == .middleClick {
                    shouldConsumeOneShot = true
                }
                mouseController.handleAction(kind, pressed: true, activeModFlags: currentCombinedFlags(extraMods: nil, forceShift: false))
            }

        case .media:
            shouldConsumeOneShot = true
            if let kind = action.media {
                emitter?.emitMediaKey(kind, down: true)
            }

        case .macro:
            shouldConsumeOneShot = true
            if let steps = action.macroSteps, !steps.isEmpty {
                playMacroSequence(steps, delayMs: action.macroDelayMs ?? 10)
            } else if let text = action.macroText, !text.isEmpty {
                typeMacro(text)
            }
        }

        if shouldConsumeOneShot {
            // Mark any currently-held OSM keys as used-while-held so releasing them won't arm a second one-shot
            for key in heldOneShotKeys.keys {
                heldOneShotKeys[key]?.usedWhileHeld = true
            }
            consumeOneShots()
        }
    }

    private func deactivateAction(_ action: KeyAction, ownerKey: String) {
        switch action.type {
        case .none, .transparent, .capsWord, .layerToggle, .layerSwitch, .layerOneShot, .macro:
            break

        case .oneShotMod:
            if let entry = heldOneShotKeys.removeValue(forKey: ownerKey) {
                releaseVirtualModifiers(entry.mods)
                if !entry.usedWhileHeld {
                    // Key was tapped cleanly -> arm one-shot modifier for next keypress!
                    for m in entry.mods {
                        oneShotModifiers.insert(m)
                    }
                    syncVirtualModifierFlags(primaryKeyCode: KeyCodes.primaryKeyCode(for: entry.mods.first ?? .lshift) ?? 56)
                }
            }

        case .key:
            if let targetKey = action.key, let spec = KeyCodes.keyIdToSpec[targetKey] {
                if spec.isModifier {
                    if let mod = modifierName(fromKeyId: targetKey) {
                        releaseVirtualModifiers([mod])
                    }
                } else {
                    let flags = currentCombinedFlags(extraMods: action.modifiers, forceShift: spec.shift)
                    emitter?.emitKey(keyCode: spec.keyCode, down: false, flags: flags, isAutorepeat: false)
                }
            }

        case .modifier:
            if let mods = action.modifiers {
                releaseVirtualModifiers(mods)
            }

        case .layerMomentary:
            let before = momentaryLayers.count
            momentaryLayers.removeAll { $0.ownerKey == ownerKey }
            if momentaryLayers.count != before {
                notifyLayerChanged()
            }

        case .mouse:
            if let kind = action.mouse {
                mouseController.handleAction(kind, pressed: false, activeModFlags: currentCombinedFlags(extraMods: nil, forceShift: false))
            }

        case .media:
            if let kind = action.media {
                emitter?.emitMediaKey(kind, down: false)
            }
        }
    }

    private func consumeOneShots() {
        if !oneShotModifiers.isEmpty {
            oneShotModifiers.removeAll()
            syncVirtualModifierFlags(primaryKeyCode: 56)
        }
        if oneShotLayerId != nil {
            oneShotLayerId = nil
            notifyLayerChanged()
        }
    }

    // MARK: - Virtual Modifiers

    private func expandMods(_ mods: [ModifierName]) -> [ModifierName] {
        var out: [ModifierName] = []
        for m in mods {
            switch m {
            case .hyper:
                out.append(contentsOf: [.lcmd, .lopt, .lctrl, .lshift])
            case .meh:
                out.append(contentsOf: [.lopt, .lctrl, .lshift])
            default:
                out.append(m)
            }
        }
        return out
    }

    private func pressVirtualModifiers(_ mods: [ModifierName]) {
        let expanded = expandMods(mods)
        for m in expanded {
            activeModifierCounts[m, default: 0] += 1
        }
        let kc = expanded.compactMap { KeyCodes.primaryKeyCode(for: $0) }.first ?? 56
        syncVirtualModifierFlags(primaryKeyCode: kc)
    }

    private func releaseVirtualModifiers(_ mods: [ModifierName]) {
        let expanded = expandMods(mods)
        for m in expanded {
            let next = (activeModifierCounts[m] ?? 0) - 1
            if next <= 0 {
                activeModifierCounts.removeValue(forKey: m)
            } else {
                activeModifierCounts[m] = next
            }
        }
        let kc = expanded.compactMap { KeyCodes.primaryKeyCode(for: $0) }.first ?? 56
        syncVirtualModifierFlags(primaryKeyCode: kc)
    }

    private func currentCombinedFlags(extraMods: [ModifierName]?, forceShift: Bool) -> CGEventFlags {
        var flags: CGEventFlags = []
        for (mod, count) in activeModifierCounts where count > 0 {
            flags.formUnion(KeyCodes.flags(for: [mod]))
        }
        for mod in oneShotModifiers {
            flags.formUnion(KeyCodes.flags(for: [mod]))
        }
        if let extraMods {
            flags.formUnion(KeyCodes.flags(for: extraMods))
        }
        if forceShift {
            flags.insert(.maskShift)
        }
        return flags
    }

    private func syncVirtualModifierFlags(primaryKeyCode: CGKeyCode) {
        let flags = currentCombinedFlags(extraMods: nil, forceShift: false)
        emitter?.emitModifierFlagsChanged(keyCode: primaryKeyCode, flags: flags)
    }

    private func modifierName(fromKeyId id: String) -> ModifierName? {
        switch id {
        case "lcmd": return .lcmd
        case "rcmd": return .rcmd
        case "lopt": return .lopt
        case "ropt": return .ropt
        case "lctrl": return .lctrl
        case "rctrl": return .rctrl
        case "lshift": return .lshift
        case "rshift": return .rshift
        default: return nil
        }
    }

    // MARK: - Macro Playback (Text & Key Sequences)

    private func typeMacro(_ text: String) {
        for ch in text {
            if let (kc, needsShift) = KeyCodes.spec(forCharacter: ch) {
                let flags: CGEventFlags = needsShift ? [.maskShift] : []
                emitter?.emitKey(keyCode: kc, down: true, flags: flags, isAutorepeat: false)
                emitter?.emitKey(keyCode: kc, down: false, flags: flags, isAutorepeat: false)
            }
        }
    }

    private func playMacroSequence(_ steps: [String], delayMs: Int) {
        let clampedDelay = max(0, min(delayMs, 250))
        for (idx, step) in steps.enumerated() {
            let emitStep = { [weak self] in
                guard let self, let spec = KeyCodes.keyIdToSpec[step] else { return }
                let flags: CGEventFlags = spec.shift ? [.maskShift] : []
                self.emitter?.emitKey(keyCode: spec.keyCode, down: true, flags: flags, isAutorepeat: false)
                self.emitter?.emitKey(keyCode: spec.keyCode, down: false, flags: flags, isAutorepeat: false)
            }
            if idx == 0 || clampedDelay == 0 {
                emitStep()
            } else {
                DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(idx * clampedDelay), execute: emitStep)
            }
        }
    }

    // MARK: - Layer Notifications & Telemetry

    private func notifyLayerChanged() {
        let layer = currentActiveLayer()
        let stack = activeLayerStack()
        let isBase = (layer.id == baseLayerId && stack.count <= 1)
        layerHud.update(layerName: layer.name, layerColorHex: layer.color, isBaseLayer: isBase)
        onActiveLayerChanged?(layer, stack)
        emitTelemetry(TelemetryEvent(
            kind: "layer",
            layerId: layer.id,
            layerName: layer.name,
            layerColor: layer.color,
            layerStack: stack,
            timestamp: Date().timeIntervalSince1970
        ))
    }

    private func emitTelemetry(_ ev: TelemetryEvent) {
        onTelemetry?(ev)
    }
}
