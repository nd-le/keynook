import React, { useState } from 'react';
import { Copy, ClipboardPaste, RotateCcw, X } from 'lucide-react';
import { KeyBinding, LayerConfig } from '../types/keymap';
import { formatActionSentence, KEY_SWATCHES } from '../data/keyCatalog';
import { getPhysicalKeyName } from '../data/macbookLayout';

interface KeyPopoverProps {
  physicalKeyId: string;
  anchorRect: DOMRect | null;
  binding: KeyBinding;
  layers: LayerConfig[];
  changingSlot: 'tap' | 'hold' | null;
  clipboardBinding: KeyBinding | null;
  onStartChangeSlot: (slot: 'tap' | 'hold') => void;
  onClearSlot: (slot: 'tap' | 'hold') => void;
  onUpdateBinding: (binding: KeyBinding) => void;
  onCopyBinding: () => void;
  onPasteBinding: () => void;
  onResetKey: () => void;
  onClose: () => void;
}

/**
 * Floating Keynook key popover anchored directly to the clicked keycap (zero layout shift).
 */
export const KeyPopover: React.FC<KeyPopoverProps> = ({
  physicalKeyId,
  anchorRect,
  binding,
  layers,
  changingSlot,
  clipboardBinding,
  onStartChangeSlot,
  onClearSlot,
  onUpdateBinding,
  onCopyBinding,
  onPasteBinding,
  onResetKey,
  onClose,
}) => {
  const [showColors, setShowColors] = useState(false);

  const tapText = formatActionSentence(binding.tap, layers);
  const hasHold = Boolean(binding.hold && binding.hold.type !== 'none' && binding.hold.type !== 'transparent');
  const holdText = hasHold ? formatActionSentence(binding.hold, layers) : null;
  const isOsm = binding.tap.type === 'one_shot_mod';

  // Compute smart fixed viewport coordinates anchored right on the clicked keycap
  const POPOVER_WIDTH = 390;
  const ESTIMATED_HEIGHT = showColors ? 350 : 280;
  const MARGIN = 12;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 820;

  let left = Math.max(MARGIN, (vw - POPOVER_WIDTH) / 2);
  let top = 260;
  let placeAbove = false;
  let caretLeft = POPOVER_WIDTH / 2;

  if (anchorRect) {
    const keyCenterX = anchorRect.left + anchorRect.width / 2;
    left = Math.min(Math.max(keyCenterX - POPOVER_WIDTH / 2, MARGIN), vw - POPOVER_WIDTH - MARGIN);
    caretLeft = Math.min(Math.max(keyCenterX - left, 20), POPOVER_WIDTH - 20);

    const spaceBelow = vh - anchorRect.bottom;
    if (spaceBelow < ESTIMATED_HEIGHT + 24 && anchorRect.top > ESTIMATED_HEIGHT + 24) {
      placeAbove = true;
      top = anchorRect.top - 10;
    } else {
      placeAbove = false;
      top = anchorRect.bottom + 10;
    }
  }

  return (
    <div
      className="fixed z-30 rounded-lg bg-[var(--bg-panel)] border border-[var(--border-strong)] p-4 text-[13px]"
      style={{
        width: POPOVER_WIDTH,
        left,
        top,
        transform: placeAbove ? 'translateY(-100%)' : undefined,
        boxShadow: 'var(--popover-shadow)',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Arrow caret pointing straight at the clicked keycap */}
      <div
        className={`w-3 h-3 bg-[var(--bg-panel)] rotate-45 absolute ${
          placeAbove
            ? 'border-r border-b border-[var(--border-strong)] -bottom-[7px]'
            : 'border-l border-t border-[var(--border-strong)] -top-[7px]'
        }`}
        style={{ left: caretLeft - 6 }}
      />

      {/* Header with Physical Key Name & Close */}
      <div className="flex items-center justify-between mb-3 pb-2 border-b border-[var(--border-subtle)]">
        <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
          Physical key: <strong className="text-[var(--text-primary)]">{getPhysicalKeyName(physicalKeyId)}</strong>
        </span>
        <button
          type="button"
          onClick={onClose}
          className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer p-0.5"
          title="Close key inspector"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Tap & Hold Rows */}
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="leading-snug text-[var(--text-primary)]">
            When{' '}
            <button
              type="button"
              onClick={() => onStartChangeSlot('tap')}
              className="kn-link underline font-medium"
            >
              tapped
            </button>
            : <strong className="font-semibold">{tapText}</strong>
          </div>
          <div className="flex items-center gap-2 shrink-0 text-[11px] font-semibold tracking-wide">
            {changingSlot === 'tap' && (
              <span className="text-[var(--text-muted)]">CHANGING...</span>
            )}
            <button
              type="button"
              onClick={() => onClearSlot('tap')}
              className="kn-link uppercase"
            >
              CLEAR
            </button>
          </div>
        </div>

        {isOsm ? (
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            This One-Shot Modifier key taps for a single keypress and holds normally while pressed.
          </p>
        ) : (
          <div className="flex items-start justify-between gap-3">
            <div className="leading-snug text-[var(--text-primary)]">
              When{' '}
              <button
                type="button"
                onClick={() => onStartChangeSlot('hold')}
                className="kn-link underline font-medium"
              >
                held
              </button>
              :{' '}
              {holdText ? (
                <strong className="font-semibold">{holdText}</strong>
              ) : (
                <span className="text-[var(--text-muted)]">click &ldquo;held&rdquo; to assign dual-function</span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0 text-[11px] font-semibold tracking-wide">
              {changingSlot === 'hold' && (
                <span className="text-[var(--text-muted)]">CHANGING...</span>
              )}
              {holdText && (
                <button
                  type="button"
                  onClick={() => onClearSlot('hold')}
                  className="kn-link uppercase"
                >
                  CLEAR
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Color Picker Row */}
      <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[var(--text-secondary)]">
            You can set a color for this key.
          </span>
          <button
            type="button"
            onClick={() => setShowColors((v) => !v)}
            className="kn-link uppercase text-[11px] font-semibold tracking-wide"
          >
            {showColors ? 'HIDE COLORS' : 'SET COLOR'}
          </button>
        </div>

        {showColors && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {KEY_SWATCHES.map((swatch) => {
              const active = (binding.color ?? '') === swatch.hex;
              return (
                <button
                  key={swatch.name}
                  type="button"
                  onClick={() =>
                    onUpdateBinding({ ...binding, color: swatch.hex || undefined })
                  }
                  title={swatch.name}
                  className={`w-6 h-6 rounded border cursor-pointer transition flex items-center justify-center ${
                    active
                      ? 'ring-2 ring-[var(--kn-link)] scale-105'
                      : 'border-[var(--border-strong)] hover:scale-105'
                  }`}
                  style={{ backgroundColor: swatch.hex || 'var(--bg-key)' }}
                >
                  {!swatch.hex && <span className="text-[10px] text-[var(--text-muted)]">∅</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Label Input Row */}
      <div className="mt-3 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <label className="text-[var(--text-secondary)]">Label this key:</label>
          <span className="text-[11px] text-[var(--text-muted)]">(12 chars max.)</span>
        </div>
        <input
          type="text"
          maxLength={14}
          value={binding.label ?? ''}
          onChange={(e) =>
            onUpdateBinding({ ...binding, label: e.target.value || undefined })
          }
          placeholder="Enter text"
          className="w-full px-3 py-1.5 rounded bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--kn-link)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
        />
      </div>

      {/* Bottom Utility Icons (Copy, Paste, Reset) */}
      <div className="mt-3.5 pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCopyBinding}
          title="Copy key binding"
          className="p-1.5 rounded hover:bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
        >
          <Copy className="w-4 h-4" />
        </button>
        {clipboardBinding && (
          <button
            type="button"
            onClick={onPasteBinding}
            title="Paste copied key binding"
            className="p-1.5 rounded hover:bg-[var(--bg-input)] text-[var(--kn-link)] transition cursor-pointer"
          >
            <ClipboardPaste className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onResetKey}
          title="Reset this key"
          className="p-1.5 rounded hover:bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
