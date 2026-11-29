import React, { useMemo, useState } from 'react';
import {
  Search,
  ChevronLeft,
  Layers,
  Laptop,
  Usb,
  ShieldCheck,
  X,
  Plus,
} from 'lucide-react';
import {
  ComboConfig,
  ConnectedKeyboard,
  EngineSettings,
  HoldFlavor,
  KeyAction,
  LayerConfig,
  ModifierName,
} from '../types/keymap';
import {
  KEY_CATALOG,
  KEY_SHORT_LABELS,
  MODIFIER_SYMBOLS,
  formatActionSentence,
  formatActionShort,
} from '../data/keyCatalog';
import { getPhysicalKeyName } from '../data/macbookLayout';

export type RightDrawerMode = 'closed' | 'picker' | 'combos' | 'settings';

interface RightDrawerProps {
  mode: RightDrawerMode;
  layers: LayerConfig[];
  selectedLayerId: string;
  // Picker props
  pickerSlotLabel?: string;
  pickerAction?: KeyAction;
  onSelectPickerAction: (action: KeyAction) => void;
  // Combos props
  combos: ComboConfig[];
  editingComboId: string | null;
  onSelectEditCombo: (id: string | null) => void;
  onHoverCombo: (combo: ComboConfig | null) => void;
  onAddCombo: () => void;
  onUpdateCombo: (combo: ComboConfig) => void;
  onDeleteCombo: (id: string) => void;
  // Settings props
  settings: EngineSettings;
  keyboards: ConnectedKeyboard[];
  liveTrackpadTouch?: {
    x: number;
    y: number;
    size: number;
    zone?: string;
    touching: boolean;
  } | null;
  onChangeSettings: (settings: EngineSettings) => void;
  onClose: () => void;
}

type BrowseCategory =
  | 'root'
  | 'letters'
  | 'numbers'
  | 'symbols'
  | 'navigation'
  | 'modifiers'
  | 'layers'
  | 'mouse'
  | 'media'
  | 'function'
  | 'macro'
  | 'special';

const MOD_OPTIONS: { id: ModifierName; label: string }[] = [
  { id: 'lcmd', label: '⌘' },
  { id: 'lopt', label: '⌥' },
  { id: 'lctrl', label: '⌃' },
  { id: 'lshift', label: '⇧' },
];

export const RightDrawer: React.FC<RightDrawerProps> = ({
  mode,
  layers,
  pickerSlotLabel,
  pickerAction,
  onSelectPickerAction,
  combos,
  editingComboId,
  onSelectEditCombo,
  onHoverCombo,
  onAddCombo,
  onUpdateCombo,
  onDeleteCombo,
  settings,
  keyboards,
  liveTrackpadTouch,
  onChangeSettings,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<BrowseCategory>('root');
  const [pickingComboAction, setPickingComboAction] = useState(false);
  const [macroStepInput, setMacroStepInput] = useState('escape');

  const editingCombo = combos.find((c) => c.id === editingComboId) ?? null;

  const activeAction = pickingComboAction && editingCombo ? editingCombo.action : pickerAction;
  const applyAction = (next: KeyAction) => {
    if (pickingComboAction && editingCombo) {
      onUpdateCombo({ ...editingCombo, action: next });
    } else {
      onSelectPickerAction(next);
    }
  };

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return KEY_CATALOG.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.shortLabel.toLowerCase().includes(q) ||
        (item.description && item.description.toLowerCase().includes(q)) ||
        item.id.toLowerCase().includes(q)
    );
  }, [search]);

  if (mode === 'closed') return null;

  const renderActionPickerBody = () => {
    const toggleMod = (mod: ModifierName) => {
      if (!activeAction || activeAction.type !== 'key') return;
      const cur = activeAction.modifiers ?? [];
      const next = cur.includes(mod) ? cur.filter((m) => m !== mod) : [...cur, mod];
      applyAction({ ...activeAction, modifiers: next.length > 0 ? next : undefined });
    };

    const isLayerAction =
      activeAction?.type === 'layer_momentary' ||
      activeAction?.type === 'layer_toggle' ||
      activeAction?.type === 'layer_switch' ||
      activeAction?.type === 'layer_one_shot';

    const layerIdx = isLayerAction
      ? layers.findIndex((l) => l.id === activeAction?.layerId)
      : -1;

    return (
      <div className="flex flex-col h-full min-h-0">
        {/* Search Header */}
        <div className="p-3 border-b border-[var(--border-subtle)] space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search keys, symbols, mouse..."
              className="w-full pl-8 pr-3 py-1.5 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--kn-link)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] font-semibold tracking-wide uppercase">
            {category !== 'root' && !search.trim() ? (
              <button
                type="button"
                onClick={() => setCategory('root')}
                className="kn-link flex items-center gap-0.5"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                BACK
              </button>
            ) : (
              <span className="text-[var(--text-muted)]">
                {pickingComboAction ? 'COMBO ACTION' : pickerSlotLabel ?? 'SELECT KEY'}
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                if (pickingComboAction) {
                  setPickingComboAction(false);
                } else {
                  onClose();
                }
              }}
              className="kn-link"
            >
              CLOSE
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
          {/* Active Action Summary + Modifiers (Exact frame_03 feel!) */}
          {!search.trim() && category === 'root' && activeAction && (
            <div className="p-3 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] space-y-2.5">
              <div className="flex items-center justify-center py-2.5 rounded bg-[var(--bg-key)] border border-[var(--border-key)]">
                {isLayerAction ? (
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                    <Layers className="w-4 h-4" />
                    <span>{layerIdx >= 0 ? layerIdx : 0}</span>
                  </div>
                ) : (
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    {formatActionShort(activeAction, layers)}
                  </span>
                )}
              </div>

              <div className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                {formatActionSentence(activeAction, layers)}
              </div>

              {/* Layer Dropdown right in drawer when Layer action selected (matches frame_03!) */}
              {isLayerAction && (
                <div className="space-y-1.5 pt-1">
                  <label className="text-[11px] text-[var(--text-secondary)] block">Layer</label>
                  <select
                    value={activeAction.layerId ?? layers[0]?.id}
                    onChange={(e) => applyAction({ ...activeAction, layerId: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-[var(--bg-key)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                  >
                    {layers.map((l, idx) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({idx})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Modifier toggles on standard key actions */}
              {activeAction.type === 'key' && (
                <div className="pt-1 space-y-1">
                  <div className="text-[11px] text-[var(--text-muted)]">Add modifiers:</div>
                  <div className="flex items-center gap-1.5">
                    {MOD_OPTIONS.map((m) => {
                      const on = activeAction.modifiers?.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleMod(m.id)}
                          className={`flex-1 py-1 rounded text-xs font-semibold border transition cursor-pointer ${
                            on
                              ? 'bg-[var(--kn-link)] border-[var(--kn-link)] text-white'
                              : 'bg-[var(--bg-key)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Search Results */}
          {search.trim() ? (
            <div className="space-y-1">
              {searchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.action.type === 'key' && activeAction?.type === 'key' && activeAction.modifiers) {
                      applyAction({ ...item.action, modifiers: activeAction.modifiers });
                    } else {
                      applyAction(item.action);
                    }
                  }}
                  className="w-full px-3 py-2 rounded bg-[var(--bg-key)] hover:bg-[var(--bg-key-hover)] border border-[var(--border-subtle)] flex items-center justify-between text-left transition cursor-pointer"
                >
                  <div className="min-w-0 pr-2">
                    <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {item.label}
                    </div>
                    {item.description && (
                      <div className="text-[10px] text-[var(--text-muted)] truncate">
                        {item.description}
                      </div>
                    )}
                  </div>
                  <span className="text-xs font-mono text-[var(--kn-link)] shrink-0">
                    {item.shortLabel}
                  </span>
                </button>
              ))}
              {searchResults.length === 0 && (
                <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                  No keys match &ldquo;{search}&rdquo;
                </div>
              )}
            </div>
          ) : category === 'root' ? (
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider px-1 pb-1">
                Browse Categories
              </div>
              {(
                [
                  ['letters', 'Letters (A–Z)', 'Standard alphabet keys'],
                  ['numbers', 'Numbers (0–9)', 'Digit keys'],
                  ['symbols', 'Symbols & Punctuation', '{ } [ ] ( ) ! @ # $ % ^ & * ~ | _ +'],
                  ['navigation', 'Navigation & Editing', 'Arrows, Esc, Tab, Enter, Backspace, Home/End'],
                  ['modifiers', 'Modifiers, OSM & Caps Word', 'Cmd, Opt, Ctrl, Shift, Hyper, Meh, One-Shot'],
                  ['layers', 'Layer Switching', 'Momentary (MO), Toggle (TG), Switch (TO), OSL'],
                  ['mouse', 'Mouse Keys', '120Hz cursor, clicks, drag, scroll, precision'],
                  ['media', 'System Control & Media', 'Brightness, volume, play/pause, Spotlight'],
                  ['macro', 'Macros (Text & Key Sequences)', 'e.g. Esc, 9, J or custom text'],
                  ['function', 'Function Keys (F1–F20)', 'Standard & extended F-keys'],
                  ['special', 'Transparent & Disabled', 'Fall-through (▽) or No-Op (✕)'],
                ] as [BrowseCategory, string, string][]
              ).map(([cat, title, desc]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className="w-full px-3 py-2 rounded bg-[var(--bg-key)] hover:bg-[var(--bg-key-hover)] border border-[var(--border-subtle)] text-left transition cursor-pointer"
                >
                  <div className="text-xs font-medium text-[var(--text-primary)]">{title}</div>
                  <div className="text-[10.5px] text-[var(--text-muted)] truncate">{desc}</div>
                </button>
              ))}
            </div>
          ) : category === 'layers' ? (
            <div className="space-y-3">
              <div className="text-[11px] text-[var(--text-muted)]">Choose layer action type:</div>
              {(
                [
                  ['layer_momentary', 'Momentary layer toggle (MO)', 'Activates layer only while key is held'],
                  ['layer_toggle', 'Layer toggle (TG)', 'Tap to toggle layer on and off'],
                  ['layer_switch', 'Switch to layer (TO)', 'Jumps exclusively to target layer'],
                  ['layer_one_shot', 'One-shot layer (OSL)', 'Activates layer for next single keypress'],
                ] as const
              ).map(([type, title, desc]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() =>
                    applyAction({
                      type,
                      layerId: activeAction?.layerId ?? layers[1]?.id ?? layers[0].id,
                    })
                  }
                  className={`w-full px-3 py-2.5 rounded border text-left transition cursor-pointer ${
                    activeAction?.type === type
                      ? 'bg-[var(--kn-link)]/15 border-[var(--kn-link)] text-[var(--text-primary)]'
                      : 'bg-[var(--bg-key)] border-[var(--border-subtle)] hover:bg-[var(--bg-key-hover)]'
                  }`}
                >
                  <div className="text-xs font-semibold text-[var(--text-primary)]">{title}</div>
                  <div className="text-[10.5px] text-[var(--text-muted)]">{desc}</div>
                </button>
              ))}

              <div className="pt-1 space-y-1.5">
                <div className="text-[11px] text-[var(--text-muted)]">Target layer:</div>
                {layers.map((l, idx) => {
                  const modeType =
                    activeAction?.type === 'layer_momentary' ||
                    activeAction?.type === 'layer_toggle' ||
                    activeAction?.type === 'layer_switch' ||
                    activeAction?.type === 'layer_one_shot'
                      ? activeAction.type
                      : 'layer_momentary';
                  const active = isLayerAction && activeAction?.layerId === l.id;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => applyAction({ type: modeType, layerId: l.id })}
                      className={`w-full px-3 py-2 rounded border text-left text-xs flex items-center justify-between cursor-pointer transition ${
                        active
                          ? 'bg-[var(--kn-link)]/15 border-[var(--kn-link)] font-semibold text-[var(--text-primary)]'
                          : 'bg-[var(--bg-key)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span>{l.name}</span>
                      <span className="font-mono text-[11px] opacity-70">{idx}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : category === 'macro' ? (
            <div className="space-y-4">
              {/* Key Sequence Builder (e.g. Esc, 9, J) */}
              <div className="p-3 rounded bg-[var(--bg-key)] border border-[var(--border-subtle)] space-y-2.5">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Key Sequence Macro
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Fires keys in sequence (like Vim <code className="font-mono">Esc, 9, J</code> or <code className="font-mono">c, i, b</code>).
                </p>

                <div className="flex flex-wrap gap-1.5">
                  {(activeAction?.macroSteps ?? []).map((step, idx) => (
                    <button
                      key={`${step}-${idx}`}
                      type="button"
                      onClick={() => {
                        const next = (activeAction?.macroSteps ?? []).filter((_, i) => i !== idx);
                        applyAction({
                          type: 'macro',
                          macroSteps: next,
                          macroDelayMs: activeAction?.macroDelayMs ?? 15,
                        });
                      }}
                      className="px-2 py-0.5 rounded bg-[var(--bg-input)] border border-[var(--border-strong)] text-xs font-mono text-[var(--text-primary)] hover:border-rose-400 cursor-pointer"
                      title="Click to remove step"
                    >
                      {KEY_SHORT_LABELS[step] ?? step} ×
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <select
                    value={macroStepInput}
                    onChange={(e) => setMacroStepInput(e.target.value)}
                    className="flex-1 px-2 py-1.5 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                  >
                    {Object.entries(KEY_SHORT_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl} ({k})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const prev = activeAction?.macroSteps ?? [];
                      applyAction({
                        type: 'macro',
                        macroSteps: [...prev, macroStepInput],
                        macroDelayMs: activeAction?.macroDelayMs ?? 15,
                      });
                    }}
                    className="px-2.5 py-1.5 rounded bg-[var(--kn-link)] text-white text-xs font-semibold cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </div>

              {/* Plain Text Macro */}
              <div className="p-3 rounded bg-[var(--bg-key)] border border-[var(--border-subtle)] space-y-2">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Or Type Text String
                </div>
                <input
                  type="text"
                  value={activeAction?.type === 'macro' ? activeAction.macroText ?? '' : ''}
                  onChange={(e) =>
                    applyAction({
                      type: 'macro',
                      macroText: e.target.value,
                    })
                  }
                  placeholder="Type text to send..."
                  className="w-full px-2.5 py-1.5 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--kn-link)] text-xs font-mono text-[var(--text-primary)] outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              {KEY_CATALOG.filter((item) => item.category === category).map((item) => {
                const selected =
                  activeAction?.type === item.action.type &&
                  (item.action.type === 'key'
                    ? activeAction.key === item.action.key
                    : item.action.type === 'mouse'
                    ? activeAction.mouse === item.action.mouse
                    : item.action.type === 'media'
                    ? activeAction.media === item.action.media
                    : item.action.type === 'modifier' || item.action.type === 'one_shot_mod'
                    ? JSON.stringify(activeAction.modifiers) === JSON.stringify(item.action.modifiers)
                    : true);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.action.type === 'key' && activeAction?.type === 'key' && activeAction.modifiers) {
                        applyAction({ ...item.action, modifiers: activeAction.modifiers });
                      } else {
                        applyAction(item.action);
                      }
                    }}
                    className={`w-full px-3 py-2 rounded border flex items-center justify-between text-left transition cursor-pointer ${
                      selected
                        ? 'bg-[var(--kn-link)]/15 border-[var(--kn-link)]'
                        : 'bg-[var(--bg-key)] hover:bg-[var(--bg-key-hover)] border-[var(--border-subtle)]'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {item.label}
                      </div>
                      {item.description && item.description !== item.label && (
                        <div className="text-[10.5px] text-[var(--text-muted)] truncate">
                          {item.description}
                        </div>
                      )}
                    </div>
                    <span className="text-xs font-mono text-[var(--text-secondary)] shrink-0">
                      {item.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderCombosBody = () => {
    if (pickingComboAction && editingCombo) {
      return renderActionPickerBody();
    }

    if (editingCombo) {
      return (
        <div className="flex flex-col h-full min-h-0">
          <div className="p-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
            <button
              type="button"
              onClick={() => onSelectEditCombo(null)}
              className="kn-link text-xs font-semibold flex items-center gap-0.5 uppercase"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              ALL COMBOS
            </button>
            <button
              type="button"
              onClick={() => onSelectEditCombo(null)}
              className="kn-link text-xs font-semibold uppercase"
            >
              DONE
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4 text-xs">
            <div className="space-y-1">
              <label className="text-[11px] text-[var(--text-muted)]">Combo Name</label>
              <input
                type="text"
                value={editingCombo.name}
                onChange={(e) => onUpdateCombo({ ...editingCombo, name: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--kn-link)] text-xs text-[var(--text-primary)] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] text-[var(--text-muted)]">
                  Trigger Keys (click on keyboard)
                </label>
                {editingCombo.keys.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onUpdateCombo({ ...editingCombo, keys: [] })}
                    className="kn-link text-[11px]"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 min-h-[30px] p-2 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)]">
                {editingCombo.keys.length === 0 ? (
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Click 2–4 keys on the keyboard...
                  </span>
                ) : (
                  editingCombo.keys.map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        onUpdateCombo({
                          ...editingCombo,
                          keys: editingCombo.keys.filter((x) => x !== k),
                        })
                      }
                      className="px-2 py-0.5 rounded bg-[#2f81f7]/20 border border-[#2f81f7] text-[var(--text-primary)] font-mono text-[11px] font-semibold cursor-pointer"
                    >
                      {getPhysicalKeyName(k)} ×
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[var(--text-muted)]">Output Action</span>
                <button
                  type="button"
                  onClick={() => {
                    setCategory('root');
                    setSearch('');
                    setPickingComboAction(true);
                  }}
                  className="kn-link text-[11px] font-semibold uppercase"
                >
                  CHANGE
                </button>
              </div>
              <div className="p-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-medium">
                {formatActionSentence(editingCombo.action, layers)}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] text-[var(--text-muted)]">Active Layers (empty = all)</div>
              <div className="flex flex-wrap gap-1.5">
                {layers.map((l, idx) => {
                  const active = editingCombo.layerIds?.includes(l.id) ?? false;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => {
                        const cur = editingCombo.layerIds ?? [];
                        const next = cur.includes(l.id)
                          ? cur.filter((x) => x !== l.id)
                          : [...cur, l.id];
                        onUpdateCombo({
                          ...editingCombo,
                          layerIds: next.length > 0 ? next : undefined,
                        });
                      }}
                      className={`px-2 py-1 rounded border text-[11px] cursor-pointer transition ${
                        active
                          ? 'bg-[var(--kn-link)]/20 border-[var(--kn-link)] text-[var(--text-primary)] font-semibold'
                          : 'bg-[var(--bg-key)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {l.name} {idx}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-[var(--text-muted)]">Combo Window</span>
                <span className="font-mono text-[var(--text-primary)]">
                  {editingCombo.timeoutMs ?? settings.comboTermMs}ms
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={120}
                step={5}
                value={editingCombo.timeoutMs ?? settings.comboTermMs}
                onChange={(e) =>
                  onUpdateCombo({ ...editingCombo, timeoutMs: Number(e.target.value) })
                }
                className="w-full accent-[#38a8f5]"
              />
            </div>
          </div>
        </div>
      );
    }

    // Combos List
    return (
      <div className="flex flex-col h-full min-h-0">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <span className="text-xs text-[var(--text-secondary)]">
            Hover over a combo to see it
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-2 divide-y divide-[var(--border-subtle)]">
          {combos.map((combo) => (
            <div
              key={combo.id}
              onMouseEnter={() => onHoverCombo(combo)}
              onMouseLeave={() => onHoverCombo(null)}
              className="py-3 group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-[var(--text-primary)] truncate">
                  {combo.name}
                </span>
                <div className="flex items-center gap-2.5 text-[11px] font-semibold tracking-wide shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectEditCombo(combo.id)}
                    className="kn-link uppercase"
                  >
                    EDIT
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCombo(combo.id)}
                    className="kn-link uppercase"
                  >
                    CLEAR
                  </button>
                </div>
              </div>
              <div className="mt-1 text-xs font-semibold text-[var(--text-primary)] leading-snug">
                {formatActionSentence(combo.action, layers)}
              </div>
              <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                {combo.keys.map((k) => getPhysicalKeyName(k)).join(' + ')}
                {combo.layerIds && combo.layerIds.length > 0 && (
                  <span>
                    {' · '}
                    {combo.layerIds
                      .map((id) => layers.find((l) => l.id === id)?.name ?? id)
                      .join(', ')}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="px-4 py-3 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onAddCombo}
            className="kn-link text-xs font-medium underline"
          >
            Add another combo
          </button>
        </div>
      </div>
    );
  };

  const renderSettingsBody = () => {
    const update = (patch: Partial<EngineSettings>) =>
      onChangeSettings({ ...settings, ...patch });
    const updateMouse = (patch: Partial<EngineSettings['mouse']>) =>
      onChangeSettings({ ...settings, mouse: { ...settings.mouse, ...patch } });

    return (
      <div className="flex flex-col h-full min-h-0">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
            Engine &amp; Mouse Settings
          </span>
          <button
            type="button"
            onClick={onClose}
            className="kn-link text-[11px] font-semibold uppercase"
          >
            CLOSE
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5 text-xs">
          {/* Tap-Hold & Combo Timing */}
          <div className="space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Tap-Hold &amp; Combos
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[var(--text-secondary)]">Tapping Term</span>
                <span className="font-mono text-[var(--kn-link)]">{settings.tappingTermMs}ms</span>
              </div>
              <input
                type="range"
                min={90}
                max={320}
                step={5}
                value={settings.tappingTermMs}
                onChange={(e) => update({ tappingTermMs: Number(e.target.value) })}
                className="w-full accent-[#38a8f5]"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[var(--text-secondary)]">Flow Tap Term</span>
                <span className="font-mono text-[var(--kn-link)]">{settings.flowTapTermMs ?? 100}ms</span>
              </div>
              <input
                type="range"
                min={0}
                max={250}
                step={10}
                value={settings.flowTapTermMs ?? 100}
                onChange={(e) => update({ flowTapTermMs: Number(e.target.value) })}
                className="w-full accent-[#38a8f5]"
              />
              <div className="text-[10.5px] text-[var(--text-muted)] mt-0.5">
                Fires tap-hold typing keys instantly on keydown during fast typing (QMK FLOW_TAP_TERM).
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[var(--text-secondary)]">Quick-Tap Repeat</span>
                <span className="font-mono text-[var(--kn-link)]">{settings.quickTapTermMs}ms</span>
              </div>
              <input
                type="range"
                min={0}
                max={240}
                step={10}
                value={settings.quickTapTermMs}
                onChange={(e) => update({ quickTapTermMs: Number(e.target.value) })}
                className="w-full accent-[#38a8f5]"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[var(--text-secondary)]">Combo Window</span>
                <span className="font-mono text-[var(--kn-link)]">{settings.comboTermMs}ms</span>
              </div>
              <input
                type="range"
                min={20}
                max={120}
                step={5}
                value={settings.comboTermMs}
                onChange={(e) => update({ comboTermMs: Number(e.target.value) })}
                className="w-full accent-[#38a8f5]"
              />
            </div>

            <div>
              <label className="text-[var(--text-secondary)] block mb-1">Hold Flavor</label>
              <select
                value={settings.holdFlavor}
                onChange={(e) => update({ holdFlavor: e.target.value as HoldFlavor })}
                className="w-full px-2.5 py-1.5 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
              >
                <option value="balanced">Balanced (Permissive Hold)</option>
                <option value="hold_on_other_key">Hold on Other Key</option>
                <option value="tap_preferred">Tap Preferred</option>
              </select>
            </div>
          </div>

          {/* Mouse Keys 120Hz */}
          <div className="space-y-3 pt-3 border-t border-[var(--border-subtle)]">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Mouse Keys (120Hz)
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[var(--text-secondary)]">Base Speed</span>
                <span className="font-mono text-[var(--text-primary)]">{Math.round(settings.mouse.baseSpeed)} px/s</span>
              </div>
              <input
                type="range"
                min={80}
                max={700}
                step={20}
                value={settings.mouse.baseSpeed}
                onChange={(e) => updateMouse({ baseSpeed: Number(e.target.value) })}
                className="w-full accent-[#38a8f5]"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[var(--text-secondary)]">Max Speed</span>
                <span className="font-mono text-[var(--text-primary)]">{Math.round(settings.mouse.maxSpeed)} px/s</span>
              </div>
              <input
                type="range"
                min={300}
                max={2000}
                step={25}
                value={settings.mouse.maxSpeed}
                onChange={(e) => updateMouse({ maxSpeed: Number(e.target.value) })}
                className="w-full accent-[#38a8f5]"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[var(--text-secondary)]">Time to Max Speed</span>
                <span className="font-mono text-[var(--text-primary)]">{Math.round(settings.mouse.accelTimeMs)} ms</span>
              </div>
              <input
                type="range"
                min={100}
                max={1200}
                step={25}
                value={settings.mouse.accelTimeMs}
                onChange={(e) => updateMouse({ accelTimeMs: Number(e.target.value) })}
                className="w-full accent-[#38a8f5]"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[var(--text-secondary)]">Scroll Speed</span>
                <span className="font-mono text-[var(--text-primary)]">{Math.round(settings.mouse.scrollSpeed)} px/s</span>
              </div>
              <input
                type="range"
                min={200}
                max={3200}
                step={50}
                value={settings.mouse.scrollSpeed}
                onChange={(e) => updateMouse({ scrollSpeed: Number(e.target.value) })}
                className="w-full accent-[#38a8f5]"
              />
            </div>
          </div>

          {/* Trackpad Thumb Zones (Experimental) */}
          {(() => {
            const tp = settings.trackpad ?? {
              enabled: false,
              leftZoneLayerId: null,
              rightZoneLayerId: null,
              zoneTopPercent: 28,
              moveCancelThreshold: 0.065,
              palmSizeThreshold: 5.0,
            };
            const updateTp = (patch: Partial<typeof tp>) =>
              update({ trackpad: { ...tp, ...patch } });
            const leftLayer = layers.find((l) => l.id === tp.leftZoneLayerId);
            const rightLayer = layers.find((l) => l.id === tp.rightZoneLayerId);

            return (
              <div className="space-y-2.5 pt-3 border-t border-[var(--border-subtle)]">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Trackpad Thumb Zones
                  </div>
                  <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-semibold">
                    BETA
                  </span>
                </div>

                <label className="flex items-start justify-between gap-2 cursor-pointer">
                  <div>
                    <div className="font-medium text-[var(--text-primary)]">Enable Thumb Layer Zones</div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      Rest a thumb on top-left/right of trackpad to hold a layer; slide to use mouse normally
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={tp.enabled}
                    onChange={(e) => updateTp({ enabled: e.target.checked })}
                    className="mt-0.5 accent-[#38a8f5]"
                  />
                </label>

                {tp.enabled && (
                  <div className="space-y-3 pt-1">
                    {/* Live Mini-Trackpad Visualizer */}
                    <div className="relative w-full h-24 rounded-md bg-[var(--bg-input)] border border-[var(--border-strong)] overflow-hidden select-none">
                      {/* Left Thumb Zone */}
                      <div
                        className="absolute top-0 left-0 border-r border-b border-dashed transition-colors flex items-center justify-center text-[10px] font-medium px-1 truncate"
                        style={{
                          width: '46%',
                          height: `${tp.zoneTopPercent}%`,
                          borderColor: leftLayer ? leftLayer.color : 'var(--border-strong)',
                          backgroundColor:
                            liveTrackpadTouch?.zone === 'left'
                              ? `${leftLayer?.color ?? '#38a8f5'}55`
                              : leftLayer
                              ? `${leftLayer.color}22`
                              : 'transparent',
                          color: leftLayer ? 'var(--text-primary)' : 'var(--text-muted)',
                        }}
                      >
                        {leftLayer ? leftLayer.name : 'L-Thumb (off)'}
                      </div>

                      {/* Right Thumb Zone */}
                      <div
                        className="absolute top-0 right-0 border-l border-b border-dashed transition-colors flex items-center justify-center text-[10px] font-medium px-1 truncate"
                        style={{
                          width: '46%',
                          height: `${tp.zoneTopPercent}%`,
                          borderColor: rightLayer ? rightLayer.color : 'var(--border-strong)',
                          backgroundColor:
                            liveTrackpadTouch?.zone === 'right'
                              ? `${rightLayer?.color ?? '#38a8f5'}55`
                              : rightLayer
                              ? `${rightLayer.color}22`
                              : 'transparent',
                          color: rightLayer ? 'var(--text-primary)' : 'var(--text-muted)',
                        }}
                      >
                        {rightLayer ? rightLayer.name : 'R-Thumb (off)'}
                      </div>

                      <div className="absolute bottom-1.5 inset-x-0 text-center text-[9.5px] text-[var(--text-muted)] pointer-events-none">
                        Normal trackpad area
                      </div>

                      {/* Live Finger Dot */}
                      {liveTrackpadTouch?.touching && (
                        <div
                          className="absolute w-3.5 h-3.5 -ml-[7px] -mt-[7px] rounded-full border-2 border-white shadow transition-transform duration-75 pointer-events-none"
                          style={{
                            left: `${Math.max(0, Math.min(100, liveTrackpadTouch.x * 100))}%`,
                            top: `${Math.max(0, Math.min(100, (1 - liveTrackpadTouch.y) * 100))}%`,
                            backgroundColor: liveTrackpadTouch.zone ? '#10b981' : '#38a8f5',
                          }}
                        />
                      )}
                    </div>

                    {/* Zone Layer Pickers */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="text-[10.5px] text-[var(--text-muted)] mb-1">Top-Left Thumb</div>
                        <select
                          value={tp.leftZoneLayerId ?? ''}
                          onChange={(e) =>
                            updateTp({ leftZoneLayerId: e.target.value || null })
                          }
                          className="w-full px-2 py-1.5 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                        >
                          <option value="">Off</option>
                          {layers.slice(1).map((l, idx) => (
                            <option key={l.id} value={l.id}>
                              {l.name} ({idx + 1})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <div className="text-[10.5px] text-[var(--text-muted)] mb-1">Top-Right Thumb</div>
                        <select
                          value={tp.rightZoneLayerId ?? ''}
                          onChange={(e) =>
                            updateTp({ rightZoneLayerId: e.target.value || null })
                          }
                          className="w-full px-2 py-1.5 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                        >
                          <option value="">Off</option>
                          {layers.slice(1).map((l, idx) => (
                            <option key={l.id} value={l.id}>
                              {l.name} ({idx + 1})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Zone Height & Slide Cancel Sliders */}
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-[var(--text-secondary)]">Top Zone Height</span>
                        <span className="font-mono text-[var(--kn-link)]">{Math.round(tp.zoneTopPercent)}%</span>
                      </div>
                      <input
                        type="range"
                        min={15}
                        max={45}
                        step={1}
                        value={tp.zoneTopPercent}
                        onChange={(e) => updateTp({ zoneTopPercent: Number(e.target.value) })}
                        className="w-full accent-[#38a8f5]"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-[var(--text-secondary)]">Slide-to-Mouse Cancel</span>
                        <span className="font-mono text-[var(--kn-link)]">
                          {Math.round(tp.moveCancelThreshold * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.02}
                        max={0.10}
                        step={0.005}
                        value={tp.moveCancelThreshold}
                        onChange={(e) => updateTp({ moveCancelThreshold: Number(e.target.value) })}
                        className="w-full accent-[#38a8f5]"
                      />
                      <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                        Slide farther than this to cancel the layer and steer the cursor. Hit Flash (⌘S) to activate.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Built-in & External Keyboard Coexistence */}
          <div className="space-y-2.5 pt-3 border-t border-[var(--border-subtle)]">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Hardware &amp; macOS
            </div>

            <label className="flex items-start justify-between gap-2 cursor-pointer">
              <div>
                <div className="font-medium text-[var(--text-primary)]">Built-in MacBook Only</div>
                <div className="text-[10.5px] text-[var(--text-muted)]">
                  Auto-bypasses external USB &amp; Bluetooth keyboards
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.builtInKeyboardOnly}
                onChange={(e) => update({ builtInKeyboardOnly: e.target.checked })}
                className="mt-0.5 accent-[#38a8f5]"
              />
            </label>

            <label className="flex items-start justify-between gap-2 cursor-pointer">
              <div>
                <div className="font-medium text-[var(--text-primary)]">Floating Layer HUD</div>
                <div className="text-[10.5px] text-[var(--text-muted)]">
                  Shows active layer pill on screen
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.showLayerHud}
                onChange={(e) => update({ showLayerHud: e.target.checked })}
                className="mt-0.5 accent-[#38a8f5]"
              />
            </label>

            <label className="flex items-start justify-between gap-2 cursor-pointer">
              <div>
                <div className="font-medium text-[var(--text-primary)]">Zero-Delay Caps Lock (hidutil)</div>
                <div className="text-[10.5px] text-[var(--text-muted)]">
                  Removes Apple Caps Lock delay &amp; LED
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.remapCapsLockHid}
                onChange={(e) => update({ remapCapsLockHid: e.target.checked })}
                className="mt-0.5 accent-[#38a8f5]"
              />
            </label>

            {keyboards.length > 0 && (
              <div className="space-y-1 pt-1">
                {keyboards.map((kb) => (
                  <div
                    key={kb.id}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[11px]"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      {kb.isBuiltIn ? (
                        <Laptop className="w-3 h-3 text-[var(--kn-link)] shrink-0" />
                      ) : (
                        <Usb className="w-3 h-3 text-amber-500 shrink-0" />
                      )}
                      <span className="truncate">{kb.product}</span>
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)] shrink-0 ml-2">
                      {kb.isBuiltIn ? 'Active' : settings.builtInKeyboardOnly ? 'Bypassed' : 'Active'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2 p-2.5 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>
                Panic pause: <code className="font-mono font-semibold text-[var(--text-primary)]">L⇧+R⇧+Esc</code>
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <aside
      className="fixed top-[104px] right-4 bottom-12 z-40 w-[348px] max-w-[calc(100vw-2rem)] rounded-lg bg-[var(--bg-panel)] border border-[var(--border-strong)] flex flex-col min-h-0 overflow-hidden"
      style={{ boxShadow: 'var(--popover-shadow)' }}
      onClick={(e) => e.stopPropagation()}
    >
      {mode === 'picker' && renderActionPickerBody()}
      {mode === 'combos' && renderCombosBody()}
      {mode === 'settings' && renderSettingsBody()}
    </aside>
  );
};
