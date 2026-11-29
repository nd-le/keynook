import { KeyAction, LayerConfig, MediaActionKind, ModifierName, MouseActionKind } from '../types/keymap';

export interface CatalogItem {
  id: string;
  label: string;
  shortLabel: string;
  description?: string;
  category:
    | 'letters'
    | 'numbers'
    | 'symbols'
    | 'navigation'
    | 'modifiers'
    | 'mouse'
    | 'media'
    | 'function'
    | 'special';
  action: KeyAction;
}

export const KEY_SHORT_LABELS: Record<string, string> = {
  a: 'A', b: 'B', c: 'C', d: 'D', e: 'E', f: 'F', g: 'G', h: 'H', i: 'I', j: 'J',
  k: 'K', l: 'L', m: 'M', n: 'N', o: 'O', p: 'P', q: 'Q', r: 'R', s: 'S', t: 'T',
  u: 'U', v: 'V', w: 'W', x: 'X', y: 'Y', z: 'Z',
  '1': '1', '2': '2', '3': '3', '4': '4', '5': '5',
  '6': '6', '7': '7', '8': '8', '9': '9', '0': '0',
  grave: '`', tilde: '~',
  exclaim: '!', at: '@', hash: '#', dollar: '$', percent: '%',
  caret: '^', ampersand: '&', asterisk: '*', lparen: '(', rparen: ')',
  minus: '-', underscore: '_', equal: '=', plus: '+',
  lbracket: '[', rbracket: ']', lbrace: '{', rbrace: '}',
  backslash: '\\', pipe: '|',
  semicolon: ';', colon: ':', quote: "'", dquote: '"',
  comma: ',', lt: '<', period: '.', gt: '>', slash: '/', question: '?',
  escape: 'Esc', tab: 'Tab', enter: '⏎', space: '␣',
  backspace: '⌫', delete: '⌦',
  left: '←', right: '→', up: '↑', down: '↓',
  home: 'Home', end: 'End', page_up: 'PgUp', page_down: 'PgDn',
  lcmd: '⌘', rcmd: 'R⌘', lopt: '⌥', ropt: 'R⌥',
  lctrl: '⌃', rctrl: 'R⌃', lshift: '⇧', rshift: 'R⇧',
  caps_lock: '⇪', fn: 'fn',
  f1: 'F1', f2: 'F2', f3: 'F3', f4: 'F4', f5: 'F5', f6: 'F6',
  f7: 'F7', f8: 'F8', f9: 'F9', f10: 'F10', f11: 'F11', f12: 'F12',
  f13: 'F13', f14: 'F14', f15: 'F15', f16: 'F16', f17: 'F17', f18: 'F18', f19: 'F19', f20: 'F20',
};

export const MODIFIER_SYMBOLS: Record<ModifierName, string> = {
  lcmd: '⌘',
  rcmd: '⌘',
  lopt: '⌥',
  ropt: '⌥',
  lctrl: '⌃',
  rctrl: '⌃',
  lshift: '⇧',
  rshift: '⇧',
  hyper: 'Hyper',
  meh: 'Meh',
};

export const MODIFIER_READABLE: Record<ModifierName, string> = {
  lcmd: 'Left Cmd',
  rcmd: 'Right Cmd',
  lopt: 'Left Opt',
  ropt: 'Right Opt',
  lctrl: 'Left Ctrl',
  rctrl: 'Right Ctrl',
  lshift: 'Left Shift',
  rshift: 'Right Shift',
  hyper: 'Hyper',
  meh: 'Meh',
};

export const MOUSE_LABELS: Record<MouseActionKind, { short: string; full: string }> = {
  move_up: { short: '🖱↑', full: 'Mouse Up' },
  move_down: { short: '🖱↓', full: 'Mouse Down' },
  move_left: { short: '🖱←', full: 'Mouse Left' },
  move_right: { short: '🖱→', full: 'Mouse Right' },
  left_click: { short: 'L-Click', full: 'Mouse Left Click' },
  right_click: { short: 'R-Click', full: 'Mouse Right Click' },
  middle_click: { short: 'M-Click', full: 'Mouse Middle Click' },
  scroll_up: { short: 'Wheel Up', full: 'Mouse Wheel Up' },
  scroll_down: { short: 'Wheel Down', full: 'Mouse Wheel Down' },
  scroll_left: { short: 'Wheel ←', full: 'Mouse Wheel Left' },
  scroll_right: { short: 'Wheel →', full: 'Mouse Wheel Right' },
  speed_slow: { short: 'Slow', full: 'Mouse Slow (Precision)' },
  speed_fast: { short: 'Fast', full: 'Mouse Fast (Warp)' },
};

export const MEDIA_LABELS: Record<MediaActionKind, { short: string; full: string }> = {
  play_pause: { short: '⏯', full: 'Play / Pause' },
  next_track: { short: '⏭', full: 'Next Track' },
  prev_track: { short: '⏮', full: 'Previous Track' },
  volume_up: { short: 'Vol+', full: 'Volume Up' },
  volume_down: { short: 'Vol-', full: 'Volume Down' },
  mute: { short: 'Mute', full: 'Mute Audio' },
  brightness_up: { short: 'Bright+', full: 'Brightness Up' },
  brightness_down: { short: 'Bright-', full: 'Brightness Down' },
  mission_control: { short: 'Mission Ctrl', full: 'Mission Control' },
  spotlight: { short: 'Spotlight', full: 'Spotlight' },
};

export function formatActionShort(action: KeyAction | undefined, layers: LayerConfig[]): string {
  if (!action) return '';
  switch (action.type) {
    case 'transparent':
      return '▽';
    case 'none':
      return '✕';
    case 'caps_word':
      return 'Caps WORD';
    case 'key': {
      const base = action.key ? (KEY_SHORT_LABELS[action.key] ?? action.key.toUpperCase()) : '?';
      if (action.modifiers && action.modifiers.length > 0) {
        const modStr = action.modifiers.map((m) => MODIFIER_SYMBOLS[m]).join('');
        return `${modStr}${base}`;
      }
      return base;
    }
    case 'modifier':
      return (action.modifiers ?? []).map((m) => MODIFIER_SYMBOLS[m]).join(' ') || 'Mod';
    case 'one_shot_mod':
      return (action.modifiers ?? []).map((m) => `${MODIFIER_READABLE[m]}+OSM`).join(' ');
    case 'layer_momentary': {
      const idx = layers.findIndex((x) => x.id === action.layerId);
      const l = layers[idx];
      return l ? `L${idx} hold` : 'Layer';
    }
    case 'layer_toggle': {
      const idx = layers.findIndex((x) => x.id === action.layerId);
      const l = layers[idx];
      return l ? `TG ${l.name}` : 'TG';
    }
    case 'layer_switch': {
      const l = layers.find((x) => x.id === action.layerId);
      return l ? `TO ${l.name}` : 'TO';
    }
    case 'layer_one_shot': {
      const l = layers.find((x) => x.id === action.layerId);
      return l ? `OSL ${l.name}` : 'OSL';
    }
    case 'mouse':
      return action.mouse ? MOUSE_LABELS[action.mouse].short : 'Mouse';
    case 'media':
      return action.media ? MEDIA_LABELS[action.media].short : 'Media';
    case 'macro':
      if (action.macroSteps && action.macroSteps.length > 0) {
        return action.macroSteps.map((s) => KEY_SHORT_LABELS[s] ?? s.toUpperCase()).join(', ');
      }
      return action.macroText ? `"${action.macroText.slice(0, 8)}"` : 'Macro';
  }
}

export function formatActionSentence(action: KeyAction | undefined, layers: LayerConfig[]): string {
  if (!action) return 'None';
  switch (action.type) {
    case 'transparent':
      return 'Transparent (passes through to lower layer)';
    case 'none':
      return 'Disabled (No-Op)';
    case 'caps_word':
      return 'Caps Word toggle';
    case 'key': {
      const base = action.key ? (KEY_SHORT_LABELS[action.key] ?? action.key.toUpperCase()) : '?';
      if (action.modifiers && action.modifiers.length > 0) {
        return `${action.modifiers.map((m) => MODIFIER_SYMBOLS[m]).join('+')}+${base}`;
      }
      return base;
    }
    case 'modifier':
      return (action.modifiers ?? []).map((m) => MODIFIER_READABLE[m]).join(' + ') || 'Modifier';
    case 'one_shot_mod': {
      const m = (action.modifiers ?? []).map((x) => MODIFIER_READABLE[x]).join(' + ');
      return `turns on ${m} for one keypress (hold to keep active)`;
    }
    case 'layer_momentary': {
      const idx = layers.findIndex((x) => x.id === action.layerId);
      const l = layers[idx];
      return l ? `activates ${l.name} (${idx})` : 'activates Layer';
    }
    case 'layer_toggle': {
      const idx = layers.findIndex((x) => x.id === action.layerId);
      const l = layers[idx];
      return l ? `toggles ${l.name} (${idx})` : 'toggles Layer';
    }
    case 'layer_switch': {
      const idx = layers.findIndex((x) => x.id === action.layerId);
      const l = layers[idx];
      return l ? `switches to ${l.name} (${idx})` : 'switches Layer';
    }
    case 'layer_one_shot': {
      const idx = layers.findIndex((x) => x.id === action.layerId);
      const l = layers[idx];
      return l ? `one-shot ${l.name} (${idx})` : 'one-shot Layer';
    }
    case 'mouse':
      return action.mouse ? MOUSE_LABELS[action.mouse].full : 'Mouse';
    case 'media':
      return action.media ? MEDIA_LABELS[action.media].full : 'Media';
    case 'macro':
      if (action.macroSteps && action.macroSteps.length > 0) {
        const seq = action.macroSteps.map((s) => KEY_SHORT_LABELS[s] ?? s.toUpperCase()).join(', ');
        return `sends these keys in sequence: ${seq}.`;
      }
      return action.macroText ? `types "${action.macroText}"` : 'Macro';
  }
}

export function formatActionHoldSubtext(action: KeyAction | undefined, layers: LayerConfig[]): {
  label: string;
  isLayer?: boolean;
  layerIndex?: number;
} | null {
  if (!action || action.type === 'none' || action.type === 'transparent') return null;
  if (action.type === 'layer_momentary' || action.type === 'layer_toggle' || action.type === 'layer_switch') {
    const idx = layers.findIndex((x) => x.id === action.layerId);
    return {
      label: idx >= 0 ? `${idx}` : 'L',
      isLayer: true,
      layerIndex: idx >= 0 ? idx : 0,
    };
  }
  if (action.type === 'modifier') {
    const first = action.modifiers?.[0];
    return {
      label: first ? MODIFIER_READABLE[first] : 'Mod',
    };
  }
  return { label: formatActionShort(action, layers) };
}

export const KEY_CATALOG: CatalogItem[] = [
  // Letters
  ...'abcdefghijklmnopqrstuvwxyz'.split('').map((ch): CatalogItem => ({
    id: `key-${ch}`,
    label: ch.toUpperCase(),
    shortLabel: ch.toUpperCase(),
    description: `Letter ${ch.toUpperCase()}`,
    category: 'letters',
    action: { type: 'key', key: ch },
  })),

  // Numbers
  ...'1234567890'.split('').map((n): CatalogItem => ({
    id: `key-${n}`,
    label: n,
    shortLabel: n,
    description: `Number ${n}`,
    category: 'numbers',
    action: { type: 'key', key: n },
  })),

  // Symbols
  ...(
    [
      ['grave', '`', 'Backtick / Grave'],
      ['tilde', '~', 'Tilde'],
      ['exclaim', '!', 'Exclamation'],
      ['at', '@', 'At sign'],
      ['hash', '#', 'Hash / Pound'],
      ['dollar', '$', 'Dollar'],
      ['percent', '%', 'Percent'],
      ['caret', '^', 'Caret'],
      ['ampersand', '&', 'Ampersand'],
      ['asterisk', '*', 'Asterisk'],
      ['lparen', '(', 'Left Parenthesis'],
      ['rparen', ')', 'Right Parenthesis'],
      ['minus', '-', 'Minus / Dash'],
      ['underscore', '_', 'Underscore'],
      ['equal', '=', 'Equal'],
      ['plus', '+', 'Plus'],
      ['lbracket', '[', 'Left Bracket'],
      ['rbracket', ']', 'Right Bracket'],
      ['lbrace', '{', 'Left Brace'],
      ['rbrace', '}', 'Right Brace'],
      ['backslash', '\\', 'Backslash'],
      ['pipe', '|', 'Pipe'],
      ['semicolon', ';', 'Semicolon'],
      ['colon', ':', 'Colon'],
      ['quote', "'", 'Single Quote'],
      ['dquote', '"', 'Double Quote'],
      ['comma', ',', 'Comma'],
      ['lt', '<', 'Less Than'],
      ['period', '.', 'Period'],
      ['gt', '>', 'Greater Than'],
      ['slash', '/', 'Forward Slash'],
      ['question', '?', 'Question Mark'],
    ] as const
  ).map(([key, sym, desc]): CatalogItem => ({
    id: `sym-${key}`,
    label: desc,
    shortLabel: sym,
    description: desc,
    category: 'symbols',
    action: { type: 'key', key },
  })),

  // Navigation & Editing
  ...(
    [
      ['escape', 'Escape', 'Esc'],
      ['tab', 'Tab', 'Tab'],
      ['enter', 'Enter / Return', '⏎'],
      ['space', 'Spacebar', '␣'],
      ['backspace', 'Backspace', '⌫'],
      ['delete', 'Forward Delete', '⌦'],
      ['left', 'Left Arrow', '←'],
      ['down', 'Down Arrow', '↓'],
      ['up', 'Up Arrow', '↑'],
      ['right', 'Right Arrow', '→'],
      ['home', 'Home', 'Home'],
      ['end', 'End', 'End'],
      ['page_up', 'Page Up', 'PgUp'],
      ['page_down', 'Page Down', 'PgDn'],
    ] as const
  ).map(([key, label, short]): CatalogItem => ({
    id: `nav-${key}`,
    label,
    shortLabel: short,
    description: label,
    category: 'navigation',
    action: { type: 'key', key },
  })),

  // Modifiers + OSM + Caps Word
  {
    id: 'caps-word',
    label: 'Caps Word',
    shortLabel: 'Caps WORD',
    description: 'Capitalizes current word until space or punctuation',
    category: 'modifiers',
    action: { type: 'caps_word' },
  },
  ...(
    [
      ['lcmd', 'Left Command (⌘)', '⌘', 'modifier', 'Standard macOS Command key'],
      ['rcmd', 'Right Command (⌘)', 'R⌘', 'modifier', 'Right Command key'],
      ['lopt', 'Left Option (⌥)', '⌥', 'modifier', 'Standard macOS Option / Alt key'],
      ['ropt', 'Right Option (⌥)', 'R⌥', 'modifier', 'Right Option / Alt key'],
      ['lctrl', 'Left Control (⌃)', '⌃', 'modifier', 'Left Control key'],
      ['rctrl', 'Right Control (⌃)', 'R⌃', 'modifier', 'Right Control key'],
      ['lshift', 'Left Shift (⇧)', '⇧', 'modifier', 'Left Shift key'],
      ['rshift', 'Right Shift (⇧)', 'R⇧', 'modifier', 'Right Shift key'],
      ['hyper', 'Hyper (⌘⌥⌃⇧)', 'Hyper', 'modifier', 'Holds all 4 modifiers together'],
      ['meh', 'Meh (⌥⌃⇧)', 'Meh', 'modifier', 'Holds Opt + Ctrl + Shift'],
      ['lshift', 'Left Shift + OSM', 'Shift+OSM', 'one_shot_mod', 'Tap for one shifted key; hold for normal Shift'],
      ['lctrl', 'Left Ctrl + OSM', 'Ctrl+OSM', 'one_shot_mod', 'Tap for one Ctrl chord; hold for normal Ctrl'],
      ['lcmd', 'Left Cmd + OSM', 'Cmd+OSM', 'one_shot_mod', 'Tap for one Cmd chord; hold for normal Cmd'],
      ['lopt', 'Left Opt + OSM', 'Opt+OSM', 'one_shot_mod', 'Tap for one Opt chord; hold for normal Opt'],
    ] as const
  ).map(([mod, label, short, type, description]): CatalogItem => ({
    id: `${type}-${mod}`,
    label,
    shortLabel: short,
    description,
    category: 'modifiers',
    action: { type, modifiers: [mod] },
  })),

  // Mouse Keys
  ...(Object.entries(MOUSE_LABELS) as [MouseActionKind, { short: string; full: string }][]).map(
    ([kind, info]): CatalogItem => ({
      id: `mouse-${kind}`,
      label: info.full,
      shortLabel: info.short,
      description: '120Hz smooth virtual mouse',
      category: 'mouse',
      action: { type: 'mouse', mouse: kind },
    })
  ),

  // Media & System Control
  ...(Object.entries(MEDIA_LABELS) as [MediaActionKind, { short: string; full: string }][]).map(
    ([kind, info]): CatalogItem => ({
      id: `media-${kind}`,
      label: info.full,
      shortLabel: info.short,
      description: 'macOS system control',
      category: 'media',
      action: { type: 'media', media: kind },
    })
  ),

  // Function Keys
  ...Array.from({ length: 20 }, (_, idx): CatalogItem => {
    const k = `f${idx + 1}`;
    return {
      id: `fn-${k}`,
      label: `F${idx + 1}`,
      shortLabel: `F${idx + 1}`,
      description: `Function key F${idx + 1}`,
      category: 'function',
      action: { type: 'key', key: k },
    };
  }),

  // Special
  {
    id: 'spec-transparent',
    label: 'Transparent',
    shortLabel: '▽',
    description: 'Falls through to lower layer',
    category: 'special',
    action: { type: 'transparent' },
  },
  {
    id: 'spec-none',
    label: 'Disabled (No-Op)',
    shortLabel: '✕',
    description: 'Swallows key press and does nothing',
    category: 'special',
    action: { type: 'none' },
  },
];

// Cozy muted keycap color palette (readable in both dark & light themes)
export const KEY_SWATCHES = [
  { name: 'None', hex: '' },
  { name: 'Moss', hex: '#2d4a18' },
  { name: 'Terracotta', hex: '#6e3414' },
  { name: 'Denim', hex: '#1d4b7a' },
  { name: 'Pine', hex: '#14585c' },
  { name: 'Plum', hex: '#4c2875' },
  { name: 'Berry', hex: '#6e1d2f' },
  { name: 'Ochre', hex: '#6e5214' },
  { name: 'Slate', hex: '#374151' },
];
