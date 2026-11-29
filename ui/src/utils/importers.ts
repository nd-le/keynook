import {
  ComboConfig,
  KeyAction,
  KeyBinding,
  KeymapConfig,
  LayerConfig,
  ModifierName,
} from '../types/keymap';
import { createCleanPassThroughPreset } from '../data/presets';

export interface ImportResult {
  config: KeymapConfig;
  format: 'keynook' | 'qmk-json' | 'qmk-c' | 'karabiner';
  summary: string;
}

const LAYER_COLORS = ['#38a8f5', '#6e3414', '#2d4a18', '#4c2875', '#14585c', '#6e5214', '#6e1d2f'];

// ============================================================================
// Auto-Detecting Entry Point
// ============================================================================

export function parseImportedLayout(rawText: string, filename = ''): ImportResult {
  const trimmed = rawText.trim();

  // 1. QMK / Oryx keymap.c source file
  if (filename.toLowerCase().endsWith('.c') || (!trimmed.startsWith('{') && !trimmed.startsWith('[') && /keymaps\s*\[/.test(trimmed))) {
    return parseQmkKeymapC(trimmed, filename);
  }

  let parsed: any;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('Unsupported file format. Please select a Keynook, QMK/VIA/Oryx (.json or keymap.c), or Karabiner-Elements (.json) file.');
  }

  // 2. Native Keynook JSON
  if (
    parsed &&
    Array.isArray(parsed.layers) &&
    parsed.layers.length > 0 &&
    typeof parsed.layers[0] === 'object' &&
    !Array.isArray(parsed.layers[0]) &&
    parsed.layers[0].keys &&
    typeof parsed.layers[0].keys === 'object'
  ) {
    const cfg = parsed as KeymapConfig;
    return {
      config: cfg,
      format: 'keynook',
      summary: `Imported Keynook layout "${cfg.name}" (${cfg.layers.length} layer${cfg.layers.length === 1 ? '' : 's'})`,
    };
  }

  // 3. Karabiner-Elements (full karabiner.json OR standalone complex modifications JSON)
  if (
    parsed &&
    (Array.isArray(parsed.profiles) ||
      Array.isArray(parsed.rules) ||
      (parsed.complex_modifications && Array.isArray(parsed.complex_modifications.rules)))
  ) {
    return parseKarabinerJson(parsed, filename);
  }

  // 4. QMK Configurator / VIA / Vial JSON (layers is string[][])
  if (parsed && Array.isArray(parsed.layers) && parsed.layers.length > 0 && Array.isArray(parsed.layers[0])) {
    return parseQmkJson(parsed, filename);
  }

  throw new Error('Unrecognized layout JSON. Supported: Keynook (.json), QMK / VIA / Oryx (.json, keymap.c), and Karabiner-Elements (.json).');
}

// ============================================================================
// QMK / VIA / Oryx Keycode Parser
// ============================================================================

const QMK_KEY_MAP: Record<string, { key: string; shift?: boolean }> = {
  // Letters
  KC_A: { key: 'a' }, KC_B: { key: 'b' }, KC_C: { key: 'c' }, KC_D: { key: 'd' },
  KC_E: { key: 'e' }, KC_F: { key: 'f' }, KC_G: { key: 'g' }, KC_H: { key: 'h' },
  KC_I: { key: 'i' }, KC_J: { key: 'j' }, KC_K: { key: 'k' }, KC_L: { key: 'l' },
  KC_M: { key: 'm' }, KC_N: { key: 'n' }, KC_O: { key: 'o' }, KC_P: { key: 'p' },
  KC_Q: { key: 'q' }, KC_R: { key: 'r' }, KC_S: { key: 's' }, KC_T: { key: 't' },
  KC_U: { key: 'u' }, KC_V: { key: 'v' }, KC_W: { key: 'w' }, KC_X: { key: 'x' },
  KC_Y: { key: 'y' }, KC_Z: { key: 'z' },
  // Numbers
  KC_0: { key: '0' }, KC_1: { key: '1' }, KC_2: { key: '2' }, KC_3: { key: '3' }, KC_4: { key: '4' },
  KC_5: { key: '5' }, KC_6: { key: '6' }, KC_7: { key: '7' }, KC_8: { key: '8' }, KC_9: { key: '9' },
  // Function keys
  KC_F1: { key: 'f1' }, KC_F2: { key: 'f2' }, KC_F3: { key: 'f3' }, KC_F4: { key: 'f4' },
  KC_F5: { key: 'f5' }, KC_F6: { key: 'f6' }, KC_F7: { key: 'f7' }, KC_F8: { key: 'f8' },
  KC_F9: { key: 'f9' }, KC_F10: { key: 'f10' }, KC_F11: { key: 'f11' }, KC_F12: { key: 'f12' },
  // Core keys
  KC_ESC: { key: 'escape' }, KC_ESCAPE: { key: 'escape' },
  KC_BSPC: { key: 'backspace' }, KC_BACKSPACE: { key: 'backspace' },
  KC_ENT: { key: 'enter' }, KC_ENTER: { key: 'enter' },
  KC_SPC: { key: 'space' }, KC_SPACE: { key: 'space' },
  KC_TAB: { key: 'tab' },
  KC_CAPS: { key: 'caps_lock' }, KC_CAPS_LOCK: { key: 'caps_lock' },
  KC_DEL: { key: 'forward_delete' }, KC_DELETE: { key: 'forward_delete' },
  // Punctuation
  KC_GRV: { key: 'grave' }, KC_GRAVE: { key: 'grave' },
  KC_MINS: { key: 'minus' }, KC_MINUS: { key: 'minus' },
  KC_EQL: { key: 'equal' }, KC_EQUAL: { key: 'equal' },
  KC_LBRC: { key: 'lbracket' }, KC_LEFT_BRACKET: { key: 'lbracket' },
  KC_RBRC: { key: 'rbracket' }, KC_RIGHT_BRACKET: { key: 'rbracket' },
  KC_BSLS: { key: 'backslash' }, KC_BACKSLASH: { key: 'backslash' },
  KC_SCLN: { key: 'semicolon' }, KC_SEMICOLON: { key: 'semicolon' },
  KC_QUOT: { key: 'quote' }, KC_QUOTE: { key: 'quote' },
  KC_COMM: { key: 'comma' }, KC_COMMA: { key: 'comma' },
  KC_DOT: { key: 'period' },
  KC_SLSH: { key: 'slash' }, KC_SLASH: { key: 'slash' },
  // Shifted symbols
  KC_EXLM: { key: 'exclaim' }, KC_AT: { key: 'at' }, KC_HASH: { key: 'hash' },
  KC_DLR: { key: 'dollar' }, KC_PERC: { key: 'percent' }, KC_CIRC: { key: 'caret' },
  KC_AMPR: { key: 'ampersand' }, KC_ASTR: { key: 'asterisk' },
  KC_LPRN: { key: 'lparen' }, KC_RPRN: { key: 'rparen' },
  KC_UNDS: { key: 'underscore' }, KC_PLUS: { key: 'plus' },
  KC_LCBR: { key: 'lbrace' }, KC_RCBR: { key: 'rbrace' },
  KC_PIPE: { key: 'pipe' }, KC_COLN: { key: 'colon' },
  KC_DQUO: { key: 'dquote' }, KC_DQT: { key: 'dquote' },
  KC_LT: { key: 'lt' }, KC_LABK: { key: 'lt' },
  KC_GT: { key: 'gt' }, KC_RABK: { key: 'gt' },
  KC_QUES: { key: 'question' }, KC_TILD: { key: 'tilde' },
  // Navigation
  KC_LEFT: { key: 'left' }, KC_DOWN: { key: 'down' }, KC_UP: { key: 'up' },
  KC_RGHT: { key: 'right' }, KC_RIGHT: { key: 'right' },
  KC_HOME: { key: 'home' }, KC_END: { key: 'end' },
  KC_PGUP: { key: 'page_up' }, KC_PAGE_UP: { key: 'page_up' },
  KC_PGDN: { key: 'page_down' }, KC_PAGE_DOWN: { key: 'page_down' },
};

const QMK_MOD_KEY_MAP: Record<string, ModifierName> = {
  KC_LCTL: 'lctrl', KC_LEFT_CTRL: 'lctrl', KC_RCTL: 'rctrl', KC_RIGHT_CTRL: 'rctrl',
  KC_LSFT: 'lshift', KC_LEFT_SHIFT: 'lshift', KC_RSFT: 'rshift', KC_RIGHT_SHIFT: 'rshift',
  KC_LALT: 'lopt', KC_LEFT_ALT: 'lopt', KC_LOPT: 'lopt',
  KC_RALT: 'ropt', KC_RIGHT_ALT: 'ropt', KC_ROPT: 'ropt',
  KC_LGUI: 'lcmd', KC_LEFT_GUI: 'lcmd', KC_LCMD: 'lcmd', KC_LWIN: 'lcmd',
  KC_RGUI: 'rcmd', KC_RIGHT_GUI: 'rcmd', KC_RCMD: 'rcmd', KC_RWIN: 'rcmd',
  MOD_LCTL: 'lctrl', MOD_RCTL: 'rctrl',
  MOD_LSFT: 'lshift', MOD_RSFT: 'rshift',
  MOD_LALT: 'lopt', MOD_RALT: 'ropt',
  MOD_LGUI: 'lcmd', MOD_RGUI: 'rcmd',
  MOD_HYPR: 'hyper', MOD_MEH: 'meh',
};

const QMK_MOUSE_MAP: Record<string, KeyAction> = {
  KC_MS_U: { type: 'mouse', mouse: 'move_up' }, KC_MS_UP: { type: 'mouse', mouse: 'move_up' },
  KC_MS_D: { type: 'mouse', mouse: 'move_down' }, KC_MS_DOWN: { type: 'mouse', mouse: 'move_down' },
  KC_MS_L: { type: 'mouse', mouse: 'move_left' }, KC_MS_LEFT: { type: 'mouse', mouse: 'move_left' },
  KC_MS_R: { type: 'mouse', mouse: 'move_right' }, KC_MS_RIGHT: { type: 'mouse', mouse: 'move_right' },
  KC_BTN1: { type: 'mouse', mouse: 'left_click' }, KC_MS_BTN1: { type: 'mouse', mouse: 'left_click' },
  KC_BTN2: { type: 'mouse', mouse: 'right_click' }, KC_MS_BTN2: { type: 'mouse', mouse: 'right_click' },
  KC_BTN3: { type: 'mouse', mouse: 'middle_click' }, KC_MS_BTN3: { type: 'mouse', mouse: 'middle_click' },
  KC_WH_U: { type: 'mouse', mouse: 'scroll_up' }, KC_MS_WH_UP: { type: 'mouse', mouse: 'scroll_up' },
  KC_WH_D: { type: 'mouse', mouse: 'scroll_down' }, KC_MS_WH_DOWN: { type: 'mouse', mouse: 'scroll_down' },
  KC_WH_L: { type: 'mouse', mouse: 'scroll_left' }, KC_MS_WH_LEFT: { type: 'mouse', mouse: 'scroll_left' },
  KC_WH_R: { type: 'mouse', mouse: 'scroll_right' }, KC_MS_WH_RIGHT: { type: 'mouse', mouse: 'scroll_right' },
  KC_ACL0: { type: 'mouse', mouse: 'speed_slow' },
  KC_ACL2: { type: 'mouse', mouse: 'speed_fast' },
};

const QMK_MEDIA_MAP: Record<string, KeyAction> = {
  KC_MPLY: { type: 'media', media: 'play_pause' }, KC_MEDIA_PLAY_PAUSE: { type: 'media', media: 'play_pause' },
  KC_MNXT: { type: 'media', media: 'next_track' }, KC_MEDIA_NEXT_TRACK: { type: 'media', media: 'next_track' },
  KC_MPRV: { type: 'media', media: 'prev_track' }, KC_MEDIA_PREV_TRACK: { type: 'media', media: 'prev_track' },
  KC_VOLU: { type: 'media', media: 'volume_up' }, KC_AUDIO_VOL_UP: { type: 'media', media: 'volume_up' },
  KC_VOLD: { type: 'media', media: 'volume_down' }, KC_AUDIO_VOL_DOWN: { type: 'media', media: 'volume_down' },
  KC_MUTE: { type: 'media', media: 'mute' }, KC_AUDIO_MUTE: { type: 'media', media: 'mute' },
  KC_BRIU: { type: 'media', media: 'brightness_up' }, KC_BRIGHTNESS_UP: { type: 'media', media: 'brightness_up' },
  KC_BRID: { type: 'media', media: 'brightness_down' }, KC_BRIGHTNESS_DOWN: { type: 'media', media: 'brightness_down' },
};

function splitTopLevelArgs(inner: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of inner) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      args.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) args.push(cur.trim());
  return args;
}

function parseQmkModExpr(expr: string): ModifierName[] {
  const parts = expr.split('|').map((s) => s.trim());
  const mods: ModifierName[] = [];
  for (const p of parts) {
    const m = QMK_MOD_KEY_MAP[p];
    if (m && !mods.includes(m)) mods.push(m);
  }
  return mods;
}

function parseQmkAction(raw: string, layerIds: string[]): KeyAction {
  const code = raw.trim();
  if (!code || code === 'KC_TRNS' || code === '_______' || code === 'KC_TRANSPARENT') {
    return { type: 'transparent' };
  }
  if (code === 'KC_NO' || code === 'XXXXXXX') {
    return { type: 'none' };
  }
  if (code === 'CW_TOGG' || code === 'CAPS_WORD' || code === 'QK_CAPS_WORD_TOGGLE') {
    return { type: 'caps_word' };
  }
  if (QMK_MOUSE_MAP[code]) return { ...QMK_MOUSE_MAP[code] };
  if (QMK_MEDIA_MAP[code]) return { ...QMK_MEDIA_MAP[code] };
  if (QMK_MOD_KEY_MAP[code]) {
    return { type: 'modifier', modifiers: [QMK_MOD_KEY_MAP[code]] };
  }
  if (QMK_KEY_MAP[code]) {
    return { type: 'key', key: QMK_KEY_MAP[code].key };
  }

  // Function-style QMK wrappers: MO(1), TG(2), TO(0), OSL(1), OSM(MOD_LSFT), C(KC_C), LGUI(KC_SPACE), etc.
  const fnMatch = code.match(/^([A-Z0-9_]+)\((.*)\)$/);
  if (fnMatch) {
    const fn = fnMatch[1];
    const args = splitTopLevelArgs(fnMatch[2]);
    const layerIdx = parseInt(args[0] ?? '0', 10);
    const targetLayerId = layerIds[layerIdx] ?? `layer-${layerIdx}`;

    if (fn === 'MO' || fn === 'TT') return { type: 'layer_momentary', layerId: targetLayerId };
    if (fn === 'TG') return { type: 'layer_toggle', layerId: targetLayerId };
    if (fn === 'TO' || fn === 'DF') return { type: 'layer_switch', layerId: targetLayerId };
    if (fn === 'OSL') return { type: 'layer_one_shot', layerId: targetLayerId };
    if (fn === 'OSM' && args[0]) {
      const mods = parseQmkModExpr(args[0]);
      if (mods.length > 0) return { type: 'one_shot_mod', modifiers: mods };
    }

    // Modifier wrappers around a keycode
    const modWrapperMap: Record<string, ModifierName[]> = {
      C: ['lctrl'], LCTL: ['lctrl'], RCTL: ['rctrl'],
      S: ['lshift'], LSFT: ['lshift'], RSFT: ['rshift'],
      A: ['lopt'], LALT: ['lopt'], RALT: ['ropt'], LOPT: ['lopt'], ROPT: ['ropt'],
      G: ['lcmd'], LGUI: ['lcmd'], RGUI: ['rcmd'], LCMD: ['lcmd'], RCMD: ['rcmd'],
      HYPR: ['hyper'], MEH: ['meh'],
      LCS: ['lctrl', 'lshift'], RCS: ['rctrl', 'rshift'],
      LCA: ['lctrl', 'lopt'], LCG: ['lctrl', 'lcmd'],
      LSA: ['lshift', 'lopt'], LSG: ['lshift', 'lcmd'], SGUI: ['lshift', 'lcmd'],
      LAG: ['lopt', 'lcmd'], RAG: ['ropt', 'rcmd'],
    };
    if (modWrapperMap[fn] && args[0]) {
      const inner = parseQmkAction(args[0], layerIds);
      if (inner.type === 'key') {
        const merged = Array.from(new Set([...modWrapperMap[fn], ...(inner.modifiers ?? [])]));
        return { type: 'key', key: inner.key, modifiers: merged };
      }
    }
  }

  return { type: 'transparent' };
}

function parseQmkBinding(raw: string, layerIds: string[]): KeyBinding {
  const code = raw.trim();
  const fnMatch = code.match(/^([A-Z0-9_]+)\((.*)\)$/);
  if (fnMatch) {
    const fn = fnMatch[1];
    const args = splitTopLevelArgs(fnMatch[2]);

    // Layer-Tap: LT(layer, kc)
    if (fn === 'LT' && args.length >= 2) {
      const layerIdx = parseInt(args[0], 10);
      const targetLayerId = layerIds[layerIdx] ?? `layer-${layerIdx}`;
      return {
        tap: parseQmkAction(args[1], layerIds),
        hold: { type: 'layer_momentary', layerId: targetLayerId },
      };
    }

    // Generic Mod-Tap: MT(mod, kc)
    if (fn === 'MT' && args.length >= 2) {
      const mods = parseQmkModExpr(args[0]);
      return {
        tap: parseQmkAction(args[1], layerIds),
        hold: mods.length > 0 ? { type: 'modifier', modifiers: mods } : undefined,
      };
    }

    // Shorthand Mod-Taps: LCTL_T(kc), LGUI_T(kc), etc.
    const mtShortMap: Record<string, ModifierName> = {
      LCTL_T: 'lctrl', CTL_T: 'lctrl', RCTL_T: 'rctrl',
      LSFT_T: 'lshift', SFT_T: 'lshift', RSFT_T: 'rshift',
      LALT_T: 'lopt', ALT_T: 'lopt', LOPT_T: 'lopt', OPT_T: 'lopt',
      RALT_T: 'ropt', ROPT_T: 'ropt',
      LGUI_T: 'lcmd', GUI_T: 'lcmd', LCMD_T: 'lcmd', CMD_T: 'lcmd',
      RGUI_T: 'rcmd', RCMD_T: 'rcmd',
      ALL_T: 'hyper', HYPR_T: 'hyper', MEH_T: 'meh',
    };
    if (mtShortMap[fn] && args[0]) {
      return {
        tap: parseQmkAction(args[0], layerIds),
        hold: { type: 'modifier', modifiers: [mtShortMap[fn]] },
      };
    }
  }

  return { tap: parseQmkAction(code, layerIds) };
}

// Physical slot maps for popular keyboard geometries -> MacBook ANSI physical keys
const LAYOUT_60_ANSI: string[] = [
  'grave', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'minus', 'equal', 'backspace',
  'tab', 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', 'lbracket', 'rbracket', 'backslash',
  'caps_lock', 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'semicolon', 'quote', 'enter',
  'lshift', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'comma', 'period', 'slash', 'rshift',
  'lctrl', 'lopt', 'lcmd', 'space', 'rcmd', 'ropt', 'fn', 'right',
];

// 52-key 4x6+4 split (e.g. Voyager): L-row0(6), R-row0(6), L-row1(6), R-row1(6), L-row2(6), R-row2(6), L-row3(6), R-row3(6), L-thumb(2), R-thumb(2)
const LAYOUT_SPLIT_52: string[] = [
  'grave', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'minus',
  'tab', 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', 'lbracket',
  'caps_lock', 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'semicolon', 'quote',
  'lshift', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'comma', 'period', 'slash', 'rshift',
  'lcmd', 'lopt', 'space', 'rcmd',
];

// 42-key 3x6+6 split (e.g. Corne)
const LAYOUT_SPLIT_42: string[] = [
  'tab', 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', 'backspace',
  'caps_lock', 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'semicolon', 'quote',
  'lshift', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'comma', 'period', 'slash', 'rshift',
  'lctrl', 'lopt', 'lcmd', 'space', 'rcmd', 'ropt',
];

function chooseSlotMap(keyCount: number, layoutName = ''): string[] {
  const lower = layoutName.toLowerCase();
  if (keyCount === 52 || lower.includes('voyager') || lower.includes('52')) return LAYOUT_SPLIT_52;
  if (keyCount === 42 || lower.includes('corne') || lower.includes('split_3x6_3')) return LAYOUT_SPLIT_42;
  if (keyCount === 61 || lower.includes('60_ansi')) return LAYOUT_60_ANSI;
  // Default: map sequentially onto main ANSI block
  return LAYOUT_60_ANSI;
}

function buildConfigFromQmkLayers(
  name: string,
  rawLayers: string[][],
  layoutName: string,
  format: 'qmk-json' | 'qmk-c'
): ImportResult {
  const base = createCleanPassThroughPreset();
  const layerIds = rawLayers.map((_, i) => (i === 0 ? 'main' : `layer-${i}`));
  const slotMap = chooseSlotMap(rawLayers[0]?.length ?? 61, layoutName);

  let mappedKeys = 0;
  let tapHoldCount = 0;

  const layers: LayerConfig[] = rawLayers.map((codes, idx) => {
    const keys: Record<string, KeyBinding> = {};
    codes.forEach((rawCode, pos) => {
      const physKey = slotMap[pos];
      if (!physKey) return;
      const binding = parseQmkBinding(rawCode, layerIds);
      if (binding.tap.type !== 'transparent' || binding.hold) {
        keys[physKey] = binding;
        mappedKeys++;
        if (binding.hold) tapHoldCount++;
      } else if (idx === 0) {
        keys[physKey] = { tap: { type: 'key', key: physKey } };
      }
    });

    // Ensure main layer has pass-through defaults for any unmapped MacBook keys
    if (idx === 0) {
      for (const [k, v] of Object.entries(base.layers[0].keys)) {
        if (!keys[k]) keys[k] = v;
      }
    }

    return {
      id: layerIds[idx],
      name: idx === 0 ? 'Main' : `Layer ${idx}`,
      color: LAYER_COLORS[idx % LAYER_COLORS.length],
      keys,
    };
  });

  return {
    config: {
      ...base,
      name: name || 'Imported QMK Layout',
      layers,
    },
    format,
    summary: `Imported QMK layout "${name}" (${layers.length} layers, ${mappedKeys} bindings, ${tapHoldCount} tap-holds)`,
  };
}

function parseQmkJson(parsed: any, filename: string): ImportResult {
  const name =
    parsed.keymap ||
    parsed.name ||
    filename.replace(/\.json$/i, '') ||
    'Imported QMK Layout';
  const layoutName = String(parsed.layout || parsed.keyboard || '');
  return buildConfigFromQmkLayers(name, parsed.layers as string[][], layoutName, 'qmk-json');
}

function parseQmkKeymapC(source: string, filename: string): ImportResult {
  // Strip C line and block comments
  const clean = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

  const rawLayers: string[][] = [];
  let layoutName = '';

  // Match LAYOUT_xxx( ... ) blocks inside keymaps[]
  const layoutRegex = /(LAYOUT[A-Za-z0-9_]*)\s*\(/g;
  let match: RegExpExecArray | null;
  while ((match = layoutRegex.exec(clean)) !== null) {
    if (!layoutName) layoutName = match[1];
    let depth = 1;
    let i = layoutRegex.lastIndex;
    let body = '';
    while (i < clean.length && depth > 0) {
      const ch = clean[i++];
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      if (depth > 0) body += ch;
    }
    const tokens = splitTopLevelArgs(body).filter(Boolean);
    if (tokens.length >= 20) {
      rawLayers.push(tokens);
    }
  }

  if (rawLayers.length === 0) {
    throw new Error('Could not find any LAYOUT(...) layer definitions in keymap.c.');
  }

  const name = filename.replace(/\.c$/i, '') || 'Imported QMK Layout';
  return buildConfigFromQmkLayers(name, rawLayers, layoutName, 'qmk-c');
}

// ============================================================================
// Karabiner-Elements JSON Parser
// ============================================================================

const KARABINER_KEY_MAP: Record<string, string> = {
  caps_lock: 'caps_lock',
  escape: 'escape',
  return_or_enter: 'enter',
  delete_or_backspace: 'backspace',
  delete_forward: 'forward_delete',
  tab: 'tab',
  spacebar: 'space',
  grave_accent_and_tilde: 'grave',
  hyphen: 'minus',
  equal_sign: 'equal',
  open_bracket: 'lbracket',
  close_bracket: 'rbracket',
  backslash: 'backslash',
  semicolon: 'semicolon',
  quote: 'quote',
  comma: 'comma',
  period: 'period',
  slash: 'slash',
  left_arrow: 'left',
  right_arrow: 'right',
  up_arrow: 'up',
  down_arrow: 'down',
  home: 'home',
  end: 'end',
  page_up: 'page_up',
  page_down: 'page_down',
  fn: 'fn',
  apple_vendor_top_case_key_code: 'fn',
};

const KARABINER_MOD_MAP: Record<string, ModifierName> = {
  left_control: 'lctrl', right_control: 'rctrl', control: 'lctrl',
  left_shift: 'lshift', right_shift: 'rshift', shift: 'lshift',
  left_option: 'lopt', right_option: 'ropt', option: 'lopt', left_alt: 'lopt', right_alt: 'ropt',
  left_command: 'lcmd', right_command: 'rcmd', command: 'lcmd', left_gui: 'lcmd', right_gui: 'rcmd',
};

function mapKarabinerKey(kc?: string): string | null {
  if (!kc) return null;
  if (KARABINER_KEY_MAP[kc]) return KARABINER_KEY_MAP[kc];
  if (KARABINER_MOD_MAP[kc]) return KARABINER_MOD_MAP[kc];
  if (/^[a-z0-9]$/.test(kc) || /^f([1-9]|1[0-2])$/.test(kc)) return kc;
  return null;
}

function mapKarabinerToAction(toItem: any): KeyAction | null {
  if (!toItem) return null;
  const kc = toItem.key_code as string | undefined;
  const mods: ModifierName[] = Array.isArray(toItem.modifiers)
    ? toItem.modifiers.map((m: string) => KARABINER_MOD_MAP[m]).filter(Boolean)
    : [];

  if (kc && KARABINER_MOD_MAP[kc] && mods.length === 0) {
    return { type: 'modifier', modifiers: [KARABINER_MOD_MAP[kc]] };
  }
  const mapped = mapKarabinerKey(kc);
  if (mapped) {
    return mods.length > 0
      ? { type: 'key', key: mapped, modifiers: mods }
      : { type: 'key', key: mapped };
  }
  return null;
}

function parseKarabinerJson(parsed: any, filename: string): ImportResult {
  const base = createCleanPassThroughPreset();
  const mainKeys = base.layers[0].keys;
  const combos: ComboConfig[] = [];
  let appliedRules = 0;

  // Support full karabiner.json (with profiles[]) or standalone complex modification JSON (with rules[])
  const profile = Array.isArray(parsed.profiles)
    ? parsed.profiles.find((p: any) => p.selected) ?? parsed.profiles[0]
    : parsed;

  const profileName =
    profile?.name ||
    parsed.title ||
    filename.replace(/\.json$/i, '') ||
    'Karabiner Import';

  // 1. Simple modifications (from.key_code -> to[0].key_code)
  const simpleMods = Array.isArray(profile?.simple_modifications)
    ? profile.simple_modifications
    : [];
  for (const mod of simpleMods) {
    const fromKey = mapKarabinerKey(mod?.from?.key_code);
    const toTarget = Array.isArray(mod?.to) ? mod.to[0] : mod?.to;
    const toAction = mapKarabinerToAction(toTarget);
    if (fromKey && toAction) {
      mainKeys[fromKey] = { tap: toAction };
      appliedRules++;
    }
  }

  // 2. Complex modifications (tap-hold, simultaneous combos, key remaps)
  const rules = Array.isArray(profile?.complex_modifications?.rules)
    ? profile.complex_modifications.rules
    : Array.isArray(parsed.rules)
      ? parsed.rules
      : [];

  for (const rule of rules) {
    const manipulators = Array.isArray(rule?.manipulators) ? rule.manipulators : [];
    for (const m of manipulators) {
      if (m.type && m.type !== 'basic') continue;
      const from = m.from;
      if (!from) continue;

      // Simultaneous keys -> Keynook Combo
      if (Array.isArray(from.simultaneous) && from.simultaneous.length >= 2) {
        const comboKeys = from.simultaneous
          .map((s: any) => mapKarabinerKey(s?.key_code))
          .filter(Boolean) as string[];
        const toAction = mapKarabinerToAction(Array.isArray(m.to) ? m.to[0] : m.to);
        if (comboKeys.length >= 2 && toAction) {
          combos.push({
            id: `combo-${combos.length + 1}`,
            name: rule.description || comboKeys.join('+').toUpperCase(),
            keys: comboKeys,
            action: toAction,
            enabled: true,
          });
          appliedRules++;
        }
        continue;
      }

      const fromKey = mapKarabinerKey(from.key_code);
      if (!fromKey) continue;

      // Skip rules gated on specific mandatory modifiers (only import base key / tap-hold rules)
      if (from.modifiers?.mandatory && from.modifiers.mandatory.length > 0) continue;

      const aloneAction = mapKarabinerToAction(Array.isArray(m.to_if_alone) ? m.to_if_alone[0] : m.to_if_alone);
      const heldAction = mapKarabinerToAction(
        Array.isArray(m.to_if_held_down)
          ? m.to_if_held_down[0]
          : m.to_if_held_down ?? (Array.isArray(m.to) ? m.to[0] : m.to)
      );

      if (aloneAction && heldAction) {
        // Classic tap-hold rule (e.g., Caps Lock -> Esc on tap, Ctrl on hold)
        mainKeys[fromKey] = { tap: aloneAction, hold: heldAction };
        appliedRules++;
      } else if (heldAction && !aloneAction) {
        mainKeys[fromKey] = { tap: heldAction };
        appliedRules++;
      }
    }
  }

  return {
    config: {
      ...base,
      name: profileName,
      combos,
    },
    format: 'karabiner',
    summary: `Imported Karabiner-Elements "${profileName}" (${appliedRules} mapping${appliedRules === 1 ? '' : 's'}${combos.length > 0 ? `, ${combos.length} combo${combos.length === 1 ? '' : 's'}` : ''})`,
  };
}
