import { KeyBinding, KeymapConfig } from '../types/keymap';
import { ALL_PHYSICAL_KEY_IDS } from './macbookLayout';

function emptyTransparentLayer(): Record<string, KeyBinding> {
  const keys: Record<string, KeyBinding> = {};
  for (const id of ALL_PHYSICAL_KEY_IDS) {
    keys[id] = { tap: { type: 'transparent' } };
  }
  return keys;
}

function cleanBaseKeys(): Record<string, KeyBinding> {
  const keys: Record<string, KeyBinding> = {};
  for (const id of ALL_PHYSICAL_KEY_IDS) {
    if (id === 'lshift') keys[id] = { tap: { type: 'modifier', modifiers: ['lshift'] } };
    else if (id === 'rshift') keys[id] = { tap: { type: 'modifier', modifiers: ['rshift'] } };
    else if (id === 'lctrl') keys[id] = { tap: { type: 'modifier', modifiers: ['lctrl'] } };
    else if (id === 'lopt') keys[id] = { tap: { type: 'modifier', modifiers: ['lopt'] } };
    else if (id === 'lcmd') keys[id] = { tap: { type: 'modifier', modifiers: ['lcmd'] } };
    else if (id === 'rcmd') keys[id] = { tap: { type: 'modifier', modifiers: ['rcmd'] } };
    else if (id === 'ropt') keys[id] = { tap: { type: 'modifier', modifiers: ['ropt'] } };
    else if (id === 'fn') keys[id] = { tap: { type: 'transparent' } };
    else keys[id] = { tap: { type: 'key', key: id } };
  }
  return keys;
}

export const DEFAULT_SETTINGS = {
  tappingTermMs: 130,
  quickTapTermMs: 130,
  flowTapTermMs: 100,
  holdFlavor: 'tap_preferred' as const,
  comboTermMs: 45,
  builtInKeyboardOnly: true,
  showLayerHud: false,
  remapCapsLockHid: true,
  mouse: {
    baseSpeed: 240,
    maxSpeed: 1300,
    accelTimeMs: 380,
    scrollSpeed: 1800,
    slowMultiplier: 0.28,
    fastMultiplier: 2.1,
  },
};

const SAGE_GREEN = '#2d4a18';
const WARM_RUST = '#6e3414';

export function createStarterPreset(): KeymapConfig {
  const mainKeys = cleanBaseKeys();
  mainKeys.caps_lock = {
    tap: { type: 'key', key: 'escape' },
    hold: { type: 'modifier', modifiers: ['lctrl'] },
    color: SAGE_GREEN,
  };
  mainKeys.lcmd = {
    tap: { type: 'modifier', modifiers: ['lcmd'] },
    hold: { type: 'layer_momentary', layerId: 'symbols' },
  };
  mainKeys.space = {
    tap: { type: 'key', key: 'space' },
    hold: { type: 'layer_momentary', layerId: 'nav_mouse' },
  };

  const symKeys = emptyTransparentLayer();
  symKeys['1'] = { tap: { type: 'key', key: 'exclaim' } };
  symKeys['2'] = { tap: { type: 'key', key: 'at' } };
  symKeys['3'] = { tap: { type: 'key', key: 'hash' } };
  symKeys['4'] = { tap: { type: 'key', key: 'dollar' } };
  symKeys['5'] = { tap: { type: 'key', key: 'percent' } };
  symKeys['6'] = { tap: { type: 'key', key: 'caret' } };
  symKeys['7'] = { tap: { type: 'key', key: 'ampersand' } };
  symKeys['8'] = { tap: { type: 'key', key: 'asterisk' } };
  symKeys['9'] = { tap: { type: 'key', key: 'lparen' } };
  symKeys['0'] = { tap: { type: 'key', key: 'rparen' } };
  symKeys.q = { tap: { type: 'key', key: 'grave' } };
  symKeys.w = { tap: { type: 'key', key: 'lbracket' } };
  symKeys.e = { tap: { type: 'key', key: 'rbracket' } };
  symKeys.r = { tap: { type: 'key', key: 'lparen' } };
  symKeys.t = { tap: { type: 'key', key: 'rparen' } };
  symKeys.a = { tap: { type: 'key', key: 'tilde' } };
  symKeys.s = { tap: { type: 'key', key: 'dquote' } };
  symKeys.d = { tap: { type: 'key', key: 'equal' } };
  symKeys.f = { tap: { type: 'key', key: 'lbrace' } };
  symKeys.g = { tap: { type: 'key', key: 'rbrace' } };
  symKeys.h = { tap: { type: 'key', key: 'dollar' } };
  symKeys.j = { tap: { type: 'key', key: 'underscore' } };
  symKeys.k = { tap: { type: 'key', key: 'langle' } };
  symKeys.l = { tap: { type: 'key', key: 'rangle' } };
  symKeys.semicolon = { tap: { type: 'key', key: 'colon' } };
  symKeys.backslash = { tap: { type: 'key', key: 'pipe' } };

  const navKeys = emptyTransparentLayer();
  navKeys.e = { tap: { type: 'mouse', mouse: 'move_up' } };
  navKeys.s = { tap: { type: 'mouse', mouse: 'move_left' } };
  navKeys.d = { tap: { type: 'mouse', mouse: 'move_down' } };
  navKeys.f = { tap: { type: 'mouse', mouse: 'move_right' } };
  navKeys.w = { tap: { type: 'mouse', mouse: 'scroll_up' }, label: 'Wheel Up' };
  navKeys.r = { tap: { type: 'mouse', mouse: 'scroll_down' }, label: 'Wheel Down' };
  navKeys.c = { tap: { type: 'mouse', mouse: 'middle_click' } };
  navKeys.space = { tap: { type: 'mouse', mouse: 'left_click' } };
  navKeys.lcmd = { tap: { type: 'mouse', mouse: 'right_click' } };
  navKeys.i = { tap: { type: 'key', key: 'up' } };
  navKeys.j = { tap: { type: 'key', key: 'left' } };
  navKeys.k = { tap: { type: 'key', key: 'down' } };
  navKeys.l = { tap: { type: 'key', key: 'right' } };
  navKeys.y = { tap: { type: 'key', key: 'escape' } };
  navKeys.u = { tap: { type: 'key', key: 'home' } };
  navKeys.o = { tap: { type: 'key', key: 'end' } };
  navKeys.z = { tap: { type: 'key', key: 'tab', modifiers: ['lctrl', 'lshift'] }, label: 'Prev Tab', color: WARM_RUST };
  navKeys.x = { tap: { type: 'key', key: 'tab', modifiers: ['lctrl'] }, label: 'Next Tab', color: WARM_RUST };

  return {
    version: 1,
    name: 'Cozy Starter',
    layers: [
      { id: 'main', name: 'Main', color: '#42a5f5', keys: mainKeys },
      { id: 'symbols', name: 'Symbols', color: '#ab47bc', keys: symKeys },
      { id: 'nav_mouse', name: 'Nav+Mouse', color: '#26a69a', keys: navKeys },
    ],
    combos: [
      {
        id: 'combo_jk_esc',
        name: 'J + K → Esc',
        keys: ['j', 'k'],
        action: { type: 'key', key: 'escape' },
        layerIds: ['main'],
        timeoutMs: 45,
        enabled: true,
      },
    ],
    settings: { ...DEFAULT_SETTINGS, mouse: { ...DEFAULT_SETTINGS.mouse } },
  };
}

export function createHomeRowModsPreset(): KeymapConfig {
  const cfg = createStarterPreset();
  cfg.name = 'Home-Row Mods';
  const main = cfg.layers[0].keys;
  main.a = { tap: { type: 'key', key: 'a' }, hold: { type: 'modifier', modifiers: ['lctrl'] } };
  main.s = { tap: { type: 'key', key: 's' }, hold: { type: 'modifier', modifiers: ['lopt'] } };
  main.d = { tap: { type: 'key', key: 'd' }, hold: { type: 'modifier', modifiers: ['lcmd'] } };
  main.f = { tap: { type: 'key', key: 'f' }, hold: { type: 'modifier', modifiers: ['lshift'] } };
  main.j = { tap: { type: 'key', key: 'j' }, hold: { type: 'modifier', modifiers: ['rshift'] } };
  main.k = { tap: { type: 'key', key: 'k' }, hold: { type: 'modifier', modifiers: ['rcmd'] } };
  main.l = { tap: { type: 'key', key: 'l' }, hold: { type: 'modifier', modifiers: ['ropt'] } };
  main.semicolon = { tap: { type: 'key', key: 'semicolon' }, hold: { type: 'modifier', modifiers: ['rctrl'] } };
  return cfg;
}

export function createCleanPassThroughPreset(): KeymapConfig {
  return {
    version: 1,
    name: 'Clean MacBook',
    layers: [{ id: 'main', name: 'Main', color: '#42a5f5', keys: cleanBaseKeys() }],
    combos: [],
    settings: { ...DEFAULT_SETTINGS, mouse: { ...DEFAULT_SETTINGS.mouse } },
  };
}

export function exportKanataKbd(config: KeymapConfig): string {
  const lines: string[] = [
    `;; Generated by Keynook — ${config.name}`,
    `;; Tap-hold timing: ${config.settings.tappingTermMs}ms`,
    ``,
    `(defcfg`,
    `  process-unmapped-keys yes`,
    `)`,
    ``,
    `(defsrc`,
    `  grv  1    2    3    4    5    6    7    8    9    0    -    =    bspc`,
    `  tab  q    w    e    r    t    y    u    i    o    p    [    ]    \\`,
    `  caps a    s    d    f    g    h    j    k    l    ;    '    ret`,
    `  lsft z    x    c    v    b    n    m    ,    .    /    rsft`,
    `  lctl lalt lmet           spc            rmet ralt`,
    `)`,
    ``,
  ];

  for (const layer of config.layers) {
    lines.push(`;; Layer: ${layer.name} (${layer.id})`);
    lines.push(`(deflayer ${layer.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`);
    const rows = [
      ['grave', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'minus', 'equal', 'backspace'],
      ['tab', 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', 'lbracket', 'rbracket', 'backslash'],
      ['caps_lock', 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'semicolon', 'quote', 'enter'],
      ['lshift', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'comma', 'period', 'slash', 'rshift'],
      ['lctrl', 'lopt', 'lcmd', 'space', 'rcmd', 'ropt'],
    ];
    for (const row of rows) {
      const cells = row.map((id) => {
        const b = layer.keys[id];
        if (!b || b.tap.type === 'transparent') return '_';
        if (b.tap.type === 'none') return 'XX';
        if (b.tap.type === 'key' && b.tap.key) return b.tap.key.slice(0, 4);
        if (b.tap.type === 'layer_momentary' && b.tap.layerId) return `(layer-while-held ${b.tap.layerId})`;
        return '_';
      });
      lines.push(`  ${cells.join(' ')}`);
    }
    lines.push(`)`);
    lines.push(``);
  }
  return lines.join('\n');
}
