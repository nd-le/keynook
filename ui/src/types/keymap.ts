export type HoldFlavor = 'balanced' | 'hold_on_other_key' | 'tap_preferred';

export type ModifierName =
  | 'lcmd'
  | 'rcmd'
  | 'lopt'
  | 'ropt'
  | 'lctrl'
  | 'rctrl'
  | 'lshift'
  | 'rshift'
  | 'hyper'
  | 'meh';

export type MouseActionKind =
  | 'move_up'
  | 'move_down'
  | 'move_left'
  | 'move_right'
  | 'left_click'
  | 'right_click'
  | 'middle_click'
  | 'scroll_up'
  | 'scroll_down'
  | 'scroll_left'
  | 'scroll_right'
  | 'speed_slow'
  | 'speed_fast';

export type MediaActionKind =
  | 'play_pause'
  | 'next_track'
  | 'prev_track'
  | 'volume_up'
  | 'volume_down'
  | 'mute'
  | 'brightness_up'
  | 'brightness_down'
  | 'mission_control'
  | 'spotlight';

export type KeyActionType =
  | 'key'
  | 'transparent'
  | 'none'
  | 'modifier'
  | 'one_shot_mod'
  | 'caps_word'
  | 'layer_momentary'
  | 'layer_toggle'
  | 'layer_switch'
  | 'layer_one_shot'
  | 'mouse'
  | 'media'
  | 'macro';

export interface KeyAction {
  type: KeyActionType;
  key?: string;
  modifiers?: ModifierName[];
  layerId?: string;
  mouse?: MouseActionKind;
  media?: MediaActionKind;
  macroText?: string;
  macroSteps?: string[];
  macroDelayMs?: number;
}

export interface KeyBinding {
  tap: KeyAction;
  hold?: KeyAction;
  label?: string;
  color?: string;
  tappingTermMs?: number;
  holdFlavor?: HoldFlavor;
}

export interface LayerConfig {
  id: string;
  name: string;
  color: string;
  keys: Record<string, KeyBinding>;
}

export interface ComboConfig {
  id: string;
  name: string;
  keys: string[];
  action: KeyAction;
  layerIds?: string[];
  timeoutMs?: number;
  enabled: boolean;
}

export interface MouseSettings {
  baseSpeed: number;
  maxSpeed: number;
  accelTimeMs: number;
  scrollSpeed: number;
  slowMultiplier: number;
  fastMultiplier: number;
}

export interface TrackpadSettings {
  enabled: boolean;
  leftZoneLayerId?: string | null;
  rightZoneLayerId?: string | null;
  zoneTopPercent: number;
  moveCancelThreshold: number;
  palmSizeThreshold: number;
}

export interface EngineSettings {
  tappingTermMs: number;
  quickTapTermMs: number;
  flowTapTermMs?: number;
  holdFlavor: HoldFlavor;
  comboTermMs: number;
  builtInKeyboardOnly: boolean;
  showLayerHud: boolean;
  remapCapsLockHid: boolean;
  mouse: MouseSettings;
  trackpad?: TrackpadSettings;
}

export interface KeymapConfig {
  version: number;
  name: string;
  layers: LayerConfig[];
  combos: ComboConfig[];
  settings: EngineSettings;
}

export interface ConnectedKeyboard {
  id: string;
  product: string;
  vendorId: number;
  productId: number;
  transport: string;
  isBuiltIn: boolean;
}

export interface EngineStatus {
  enabled: boolean;
  accessibilityGranted: boolean;
  eventTapActive: boolean;
  activeLayerId: string;
  activeLayerName: string;
  activeLayerColor: string;
  activeLayerStack: string[];
  keyboards: ConnectedKeyboard[];
  builtInKeyboardOnly: boolean;
  configName: string;
  port: number;
}

export interface TelemetryEvent {
  kind: 'key' | 'layer' | 'combo' | 'status' | 'trackpad';
  keyId?: string;
  pressed?: boolean;
  actionLabel?: string;
  layerId?: string;
  layerName?: string;
  layerColor?: string;
  layerStack?: string[];
  comboName?: string;
  enabled?: boolean;
  trackpadX?: number;
  trackpadY?: number;
  trackpadSize?: number;
  trackpadZone?: string;
  trackpadTouching?: boolean;
  timestamp: number;
}
