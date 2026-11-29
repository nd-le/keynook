import React, { useState } from 'react';
import {
  Plus,
  Settings,
  ArrowLeftRight,
  Combine,
  ChevronDown,
  Pencil,
  Copy,
  Trash2,
  X,
} from 'lucide-react';
import { LayerConfig } from '../types/keymap';
import { KEY_SWATCHES } from '../data/keyCatalog';

interface LayerBarProps {
  layers: LayerConfig[];
  selectedLayerId: string;
  liveActiveLayerId?: string;
  comboCount: number;
  swapMode: boolean;
  combosOpen: boolean;
  settingsOpen: boolean;
  paintColor: string | null;
  onSelectLayer: (id: string) => void;
  onAddLayer: () => void;
  onRenameLayer: (id: string, name: string) => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onToggleSwapMode: () => void;
  onToggleCombos: () => void;
  onToggleSettings: () => void;
  onSelectPaintColor: (hex: string | null) => void;
}

export const LayerBar: React.FC<LayerBarProps> = ({
  layers,
  selectedLayerId,
  liveActiveLayerId,
  comboCount,
  swapMode,
  combosOpen,
  settingsOpen,
  paintColor,
  onSelectLayer,
  onAddLayer,
  onRenameLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onToggleSwapMode,
  onToggleCombos,
  onToggleSettings,
  onSelectPaintColor,
}) => {
  const [menuLayerId, setMenuLayerId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const beginRename = (layer: LayerConfig) => {
    setMenuLayerId(null);
    setRenamingId(layer.id);
    setRenameValue(layer.name);
  };

  const commitRename = () => {
    if (renamingId && renameValue.trim()) {
      onRenameLayer(renamingId, renameValue.trim());
    }
    setRenamingId(null);
  };

  return (
    <div className="mb-4">
      {/* Full-Width Layer Tab Strip */}
      <div className="flex items-stretch bg-[var(--bg-bar)] border border-[var(--border-subtle)] rounded-t overflow-visible">
        <div className="flex items-stretch flex-1 overflow-x-auto">
          {layers.map((layer, idx) => {
            const isSelected = layer.id === selectedLayerId;
            const isLive = layer.id === liveActiveLayerId;
            const isRenaming = renamingId === layer.id;

            return (
              <div
                key={layer.id}
                className={`relative flex items-center border-r border-[var(--border-subtle)] transition ${
                  isSelected
                    ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-key-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isRenaming ? (
                  <div className="px-3 py-2 flex items-center gap-1.5">
                    <input
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      className="w-24 px-1.5 py-0.5 text-xs bg-[var(--bg-input)] border border-[var(--kn-link)] rounded outline-none text-[var(--text-primary)]"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        setMenuLayerId((cur) => (cur === layer.id ? null : layer.id));
                      } else {
                        onSelectLayer(layer.id);
                        setMenuLayerId(null);
                      }
                    }}
                    className="px-4 py-2.5 text-[13px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {isLive && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-emerald-400"
                        title="Currently active on MacBook"
                      />
                    )}
                    <span>{layer.name}</span>
                    <span className="font-bold opacity-85">{idx}</span>
                    <ChevronDown className="w-3 h-3 opacity-60 ml-0.5" />
                  </button>
                )}

                {/* Layer Dropdown Menu */}
                {menuLayerId === layer.id && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenuLayerId(null)} />
                    <div
                      className="absolute left-0 top-full mt-1 w-44 rounded bg-[var(--bg-panel)] border border-[var(--border-strong)] p-1 z-50"
                      style={{ boxShadow: 'var(--popover-shadow)' }}
                    >
                      <button
                        type="button"
                        onClick={() => beginRename(layer)}
                        className="w-full flex items-center gap-2 px-3 py-1.5 rounded hover:bg-[var(--bg-input)] text-xs text-[var(--text-primary)] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[var(--kn-link)]" />
                        Rename layer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDuplicateLayer(layer.id);
                          setMenuLayerId(null);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-1.5 rounded hover:bg-[var(--bg-input)] text-xs text-[var(--text-primary)] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-[var(--kn-link)]" />
                        Duplicate layer
                      </button>
                      {idx > 0 && (
                        <>
                          <div className="my-1 border-t border-[var(--border-subtle)]" />
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteLayer(layer.id);
                              setMenuLayerId(null);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-1.5 rounded hover:bg-rose-500/15 text-xs text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete layer
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Right Side of Tab Strip: Add Layer (+) and Settings Gear with badge */}
        <button
          type="button"
          onClick={onAddLayer}
          title="Add a new layer"
          className="px-3.5 border-l border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-key-hover)] transition cursor-pointer flex items-center justify-center"
        >
          <Plus className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleSettings}
          title="Engine, Tap-Hold & Mouse Keys Settings"
          className={`relative px-3.5 border-l border-[var(--border-subtle)] transition cursor-pointer flex items-center justify-center ${
            settingsOpen
              ? 'bg-[var(--bg-canvas)] text-[var(--kn-link)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-key-hover)]'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span className="absolute top-1.5 right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[var(--kn-link)] text-white text-[9px] font-bold flex items-center justify-center leading-none">
            {comboCount}
          </span>
        </button>
      </div>

      {/* Sub-Toolbar: Swap keys | Combos  ...  Click here to set colors for this layer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 px-1 text-xs">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onToggleSwapMode}
            className={`flex items-center gap-1.5 transition cursor-pointer ${
              swapMode
                ? 'text-amber-400 font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Swap keys
          </button>

          <button
            type="button"
            onClick={onToggleCombos}
            className={`flex items-center gap-1.5 transition cursor-pointer ${
              combosOpen
                ? 'text-[var(--kn-link)] font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Combine className="w-3.5 h-3.5" />
            Combos
            {comboCount > 0 && (
              <span className="text-[11px] opacity-70">({comboCount})</span>
            )}
          </button>
        </div>

        {/* Layer Color Painter */}
        {paintColor === null ? (
          <button
            type="button"
            onClick={() => onSelectPaintColor(KEY_SWATCHES[1].hex)}
            className="kn-link text-xs"
          >
            Click here to set colors for this layer
          </button>
        ) : (
          <div className="flex items-center gap-2 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded px-2.5 py-1">
            <span className="text-[11px] text-[var(--text-secondary)]">Click keys to paint:</span>
            <div className="flex items-center gap-1">
              {KEY_SWATCHES.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  onClick={() => onSelectPaintColor(s.hex)}
                  title={s.name}
                  className={`w-4 h-4 rounded-sm border cursor-pointer transition ${
                    paintColor === s.hex ? 'ring-2 ring-[var(--kn-link)] scale-110' : 'border-[var(--border-strong)]'
                  }`}
                  style={{ backgroundColor: s.hex || 'var(--bg-key)' }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => onSelectPaintColor(null)}
              className="ml-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Exit color painting"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
