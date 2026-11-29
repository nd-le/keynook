export interface PhysicalKeyDef {
  id: string;
  defaultLabel: string;
  subLabel?: string;
  /** Width in standard key units (1u = normal alpha key). Total row width = 14.5u */
  width: number;
  height?: 'normal' | 'short' | 'half';
  isModifier?: boolean;
  /** Optional arrow cluster marker for inverted-T rendering */
  arrowGroup?: 'left' | 'up-down' | 'right';
}

export interface KeyboardRow {
  id: string;
  heightClass: string;
  keys: PhysicalKeyDef[];
}

/**
 * Exact Apple MacBook Pro / MacBook Air ANSI physical keyboard layout.
 * Every row sums to 14.5u for crisp edge-to-edge alignment!
 */
export const MACBOOK_ROWS: KeyboardRow[] = [
  {
    id: 'fn-row',
    heightClass: 'h-10',
    keys: [
      { id: 'escape', defaultLabel: 'esc', width: 1.5, height: 'short' },
      { id: 'f1', defaultLabel: 'F1', width: 1.083, height: 'short' },
      { id: 'f2', defaultLabel: 'F2', width: 1.083, height: 'short' },
      { id: 'f3', defaultLabel: 'F3', width: 1.083, height: 'short' },
      { id: 'f4', defaultLabel: 'F4', width: 1.083, height: 'short' },
      { id: 'f5', defaultLabel: 'F5', width: 1.083, height: 'short' },
      { id: 'f6', defaultLabel: 'F6', width: 1.083, height: 'short' },
      { id: 'f7', defaultLabel: 'F7', width: 1.083, height: 'short' },
      { id: 'f8', defaultLabel: 'F8', width: 1.083, height: 'short' },
      { id: 'f9', defaultLabel: 'F9', width: 1.083, height: 'short' },
      { id: 'f10', defaultLabel: 'F10', width: 1.083, height: 'short' },
      { id: 'f11', defaultLabel: 'F11', width: 1.083, height: 'short' },
      { id: 'f12', defaultLabel: 'F12', width: 1.083, height: 'short' },
    ],
  },
  {
    id: 'num-row',
    heightClass: 'h-[58px]',
    keys: [
      { id: 'grave', defaultLabel: '`', subLabel: '~', width: 1 },
      { id: '1', defaultLabel: '1', subLabel: '!', width: 1 },
      { id: '2', defaultLabel: '2', subLabel: '@', width: 1 },
      { id: '3', defaultLabel: '3', subLabel: '#', width: 1 },
      { id: '4', defaultLabel: '4', subLabel: '$', width: 1 },
      { id: '5', defaultLabel: '5', subLabel: '%', width: 1 },
      { id: '6', defaultLabel: '6', subLabel: '^', width: 1 },
      { id: '7', defaultLabel: '7', subLabel: '&', width: 1 },
      { id: '8', defaultLabel: '8', subLabel: '*', width: 1 },
      { id: '9', defaultLabel: '9', subLabel: '(', width: 1 },
      { id: '0', defaultLabel: '0', subLabel: ')', width: 1 },
      { id: 'minus', defaultLabel: '-', subLabel: '_', width: 1 },
      { id: 'equal', defaultLabel: '=', subLabel: '+', width: 1 },
      { id: 'backspace', defaultLabel: '⌫', width: 1.5, isModifier: true },
    ],
  },
  {
    id: 'top-row',
    heightClass: 'h-[58px]',
    keys: [
      { id: 'tab', defaultLabel: '⇥', width: 1.5, isModifier: true },
      { id: 'q', defaultLabel: 'Q', width: 1 },
      { id: 'w', defaultLabel: 'W', width: 1 },
      { id: 'e', defaultLabel: 'E', width: 1 },
      { id: 'r', defaultLabel: 'R', width: 1 },
      { id: 't', defaultLabel: 'T', width: 1 },
      { id: 'y', defaultLabel: 'Y', width: 1 },
      { id: 'u', defaultLabel: 'U', width: 1 },
      { id: 'i', defaultLabel: 'I', width: 1 },
      { id: 'o', defaultLabel: 'O', width: 1 },
      { id: 'p', defaultLabel: 'P', width: 1 },
      { id: 'lbracket', defaultLabel: '[', subLabel: '{', width: 1 },
      { id: 'rbracket', defaultLabel: ']', subLabel: '}', width: 1 },
      { id: 'backslash', defaultLabel: '\\', subLabel: '|', width: 1 },
    ],
  },
  {
    id: 'home-row',
    heightClass: 'h-[58px]',
    keys: [
      { id: 'caps_lock', defaultLabel: '⇪', width: 1.75, isModifier: true },
      { id: 'a', defaultLabel: 'A', width: 1 },
      { id: 's', defaultLabel: 'S', width: 1 },
      { id: 'd', defaultLabel: 'D', width: 1 },
      { id: 'f', defaultLabel: 'F', width: 1 },
      { id: 'g', defaultLabel: 'G', width: 1 },
      { id: 'h', defaultLabel: 'H', width: 1 },
      { id: 'j', defaultLabel: 'J', width: 1 },
      { id: 'k', defaultLabel: 'K', width: 1 },
      { id: 'l', defaultLabel: 'L', width: 1 },
      { id: 'semicolon', defaultLabel: ';', subLabel: ':', width: 1 },
      { id: 'quote', defaultLabel: "'", subLabel: '"', width: 1 },
      { id: 'enter', defaultLabel: '⏎', width: 1.75, isModifier: true },
    ],
  },
  {
    id: 'bottom-alpha-row',
    heightClass: 'h-[58px]',
    keys: [
      { id: 'lshift', defaultLabel: '⇧', width: 2.25, isModifier: true },
      { id: 'z', defaultLabel: 'Z', width: 1 },
      { id: 'x', defaultLabel: 'X', width: 1 },
      { id: 'c', defaultLabel: 'C', width: 1 },
      { id: 'v', defaultLabel: 'V', width: 1 },
      { id: 'b', defaultLabel: 'B', width: 1 },
      { id: 'n', defaultLabel: 'N', width: 1 },
      { id: 'm', defaultLabel: 'M', width: 1 },
      { id: 'comma', defaultLabel: ',', subLabel: '<', width: 1 },
      { id: 'period', defaultLabel: '.', subLabel: '>', width: 1 },
      { id: 'slash', defaultLabel: '/', subLabel: '?', width: 1 },
      { id: 'rshift', defaultLabel: '⇧', width: 2.25, isModifier: true },
    ],
  },
  {
    id: 'space-row',
    heightClass: 'h-[58px]',
    keys: [
      { id: 'fn', defaultLabel: 'fn', width: 1, isModifier: true },
      { id: 'lctrl', defaultLabel: '⌃', width: 1, isModifier: true },
      { id: 'lopt', defaultLabel: '⌥', width: 1, isModifier: true },
      { id: 'lcmd', defaultLabel: '⌘', width: 1.25, isModifier: true },
      { id: 'space', defaultLabel: 'Space', width: 5 },
      { id: 'rcmd', defaultLabel: '⌘', width: 1.25, isModifier: true },
      { id: 'ropt', defaultLabel: '⌥', width: 1, isModifier: true },
      { id: 'left', defaultLabel: '←', width: 1, arrowGroup: 'left' },
      { id: 'up', defaultLabel: '↑', width: 1, arrowGroup: 'up-down' },
      { id: 'right', defaultLabel: '→', width: 1, arrowGroup: 'right' },
    ],
  },
];

export const ALL_PHYSICAL_KEY_IDS: string[] = [
  'escape', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12',
  'grave', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'minus', 'equal', 'backspace',
  'tab', 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', 'lbracket', 'rbracket', 'backslash',
  'caps_lock', 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'semicolon', 'quote', 'enter',
  'lshift', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'comma', 'period', 'slash', 'rshift',
  'fn', 'lctrl', 'lopt', 'lcmd', 'space', 'rcmd', 'ropt', 'left', 'up', 'down', 'right',
];

export const PHYSICAL_KEY_LABELS: Record<string, string> = {
  escape: 'Esc',
  f1: 'F1', f2: 'F2', f3: 'F3', f4: 'F4', f5: 'F5', f6: 'F6',
  f7: 'F7', f8: 'F8', f9: 'F9', f10: 'F10', f11: 'F11', f12: 'F12',
  grave: '`', minus: '-', equal: '=', backspace: '⌫',
  tab: 'Tab', lbracket: '[', rbracket: ']', backslash: '\\',
  caps_lock: 'Caps', semicolon: ';', quote: "'", enter: 'Return',
  lshift: 'L-Shift', rshift: 'R-Shift', comma: ',', period: '.', slash: '/',
  fn: 'Fn', lctrl: 'L-Ctrl', lopt: 'L-Opt', lcmd: 'L-Cmd',
  space: 'Space', rcmd: 'R-Cmd', ropt: 'R-Opt', rctrl: 'R-Ctrl',
  left: '←', up: '↑', down: '↓', right: '→',
};

export function getPhysicalKeyName(id: string): string {
  return PHYSICAL_KEY_LABELS[id] ?? id.toUpperCase();
}
