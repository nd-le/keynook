import React from 'react';
import { Layers } from 'lucide-react';
import { ComboConfig, KeyBinding, LayerConfig } from '../types/keymap';
import { MACBOOK_ROWS, PhysicalKeyDef } from '../data/macbookLayout';
import { formatActionHoldSubtext, formatActionShort } from '../data/keyCatalog';

interface KeyboardViewProps {
  layers: LayerConfig[];
  selectedLayer: LayerConfig;
  combos: ComboConfig[];
  selectedKeyId: string | null;
  pressedKeys: Set<string>;
  highlightedComboKeys?: Set<string>;
  comboPickMode?: boolean;
  pickedComboKeys?: string[];
  swapSourceKeyId?: string | null;
  onKeyClick: (keyId: string, anchorRect: DOMRect) => void;
}

export const KeyboardView: React.FC<KeyboardViewProps> = ({
  layers,
  selectedLayer,
  combos,
  selectedKeyId,
  pressedKeys,
  highlightedComboKeys,
  comboPickMode = false,
  pickedComboKeys = [],
  swapSourceKeyId = null,
  onKeyClick,
}) => {
  const baseLayer = layers[0];

  const renderKeycap = (
    keyDef: PhysicalKeyDef,
    heightClass: string,
    overrideId?: string,
    insideColumn: boolean = false
  ) => {
    const id = overrideId ?? keyDef.id;
    const binding: KeyBinding | undefined = selectedLayer.keys[id];
    const isTransparent = !binding || (binding.tap.type === 'transparent' && !binding.hold);
    const isBlocked = binding?.tap.type === 'none' && !binding.hold;

    const baseBinding = selectedLayer.id !== baseLayer.id ? baseLayer.keys[id] : undefined;

    const tapLabel = isTransparent
      ? baseBinding
        ? baseBinding.label || formatActionShort(baseBinding.tap, layers)
        : ''
      : binding?.label || formatActionShort(binding?.tap, layers);

    const holdInfo = !isTransparent ? formatActionHoldSubtext(binding?.hold, layers) : null;
    const hasHold = Boolean(holdInfo);

    const fillHex = !isTransparent ? binding?.color : undefined;
    const isSelected = !comboPickMode && selectedKeyId === id;
    const isPressed = pressedKeys.has(id);
    const isSwapSource = swapSourceKeyId === id;
    const isComboPicked = comboPickMode && pickedComboKeys.includes(id);
    const isComboBlue = isComboPicked || Boolean(highlightedComboKeys?.has(id));

    return (
      <button
        key={id}
        type="button"
        onClick={(e) => onKeyClick(id, e.currentTarget.getBoundingClientRect())}
        style={{
          ...(insideColumn ? { width: '100%' } : { flexGrow: keyDef.width, flexBasis: 0 }),
          backgroundColor: fillHex || undefined,
          borderColor: fillHex ? 'rgba(255,255,255,0.14)' : undefined,
          color: fillHex ? '#f3f4f6' : undefined,
        }}
        className={`kn-key ${heightClass} ${insideColumn ? 'shrink-0' : ''} flex flex-col items-center justify-center px-1 overflow-hidden cursor-pointer ${
          isTransparent ? 'transparent-key' : ''
        } ${isSelected ? 'selected' : ''} ${isPressed ? 'pressed' : ''} ${
          isComboBlue ? 'combo-blue' : ''
        } ${isSwapSource ? 'swap-source' : ''}`}
      >
        {/* Combo Pick Order Badge */}
        {isComboPicked && (
          <span className="absolute top-0.5 right-0.5 px-1 rounded-sm bg-[#2f81f7] text-white text-[9px] font-bold leading-tight">
            {pickedComboKeys.indexOf(id) + 1}
          </span>
        )}

        {/* Primary Tap Legend */}
        <span
          className={`leading-[1.15] text-center break-words max-w-full ${
            isTransparent
              ? 'text-[var(--text-muted)] text-[12px] opacity-55'
              : isBlocked
              ? 'text-rose-400 text-xs'
              : tapLabel.length > 8
              ? 'text-[10px] font-medium'
              : tapLabel.length > 4
              ? 'text-[11px] font-medium'
              : 'text-[13px] font-normal'
          }`}
        >
          {tapLabel || (isTransparent ? '' : '·')}
        </span>

        {/* Dual-Function Hold Indicator */}
        {hasHold && holdInfo && (
          <div className="flex items-center justify-center gap-0.5 mt-0.5 leading-none opacity-75">
            {holdInfo.isLayer ? (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium">
                <Layers className="w-2.5 h-2.5" />
                <span>{holdInfo.label}</span>
                <span className="text-[8px] opacity-80 ml-0.5">hold</span>
              </span>
            ) : (
              <span className="text-[9.5px] font-normal truncate max-w-full">
                {holdInfo.label}
              </span>
            )}
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="w-full">
      {comboPickMode && (
        <div className="mb-2.5 px-3 py-2 rounded bg-[#2f81f7]/12 border border-[#2f81f7]/45 text-[var(--text-primary)] text-xs flex items-center justify-between">
          <span>
            Click 2 to 4 keys directly on the keyboard to set this combo&rsquo;s trigger keys.
          </span>
          <span className="font-mono text-[11px] text-[var(--kn-link)] font-semibold">
            {pickedComboKeys.length} selected
          </span>
        </div>
      )}

      {swapSourceKeyId && (
        <div className="mb-2.5 px-3 py-2 rounded bg-amber-500/12 border border-amber-500/45 text-[var(--text-primary)] text-xs">
          <strong>Swap keys:</strong> Click a second key to swap it with{' '}
          <strong className="font-mono">{swapSourceKeyId.toUpperCase()}</strong>.
        </div>
      )}

      {/* Clean Matte MacBook Keyboard Deck */}
      <div className="rounded-lg bg-[var(--bg-panel-elevated)] border border-[var(--border-subtle)] p-3 sm:p-4">
        <div className="flex flex-col gap-1.5">
          {MACBOOK_ROWS.map((row) => (
            <div key={row.id} className="flex items-stretch gap-1.5 w-full">
              {row.keys.map((keyDef) => {
                if (keyDef.arrowGroup === 'up-down') {
                  return (
                    <div
                      key="up-down-stack"
                      style={{ flexGrow: keyDef.width, flexBasis: 0 }}
                      className="flex flex-col gap-1 h-[58px]"
                    >
                      {renderKeycap({ ...keyDef, id: 'up', defaultLabel: '↑', width: 1 }, 'h-[27px]', 'up', true)}
                      {renderKeycap({ ...keyDef, id: 'down', defaultLabel: '↓', width: 1 }, 'h-[27px]', 'down', true)}
                    </div>
                  );
                }
                if (keyDef.arrowGroup === 'left' || keyDef.arrowGroup === 'right') {
                  return (
                    <div
                      key={keyDef.id}
                      style={{ flexGrow: keyDef.width, flexBasis: 0 }}
                      className="flex flex-col justify-end h-[58px]"
                    >
                      {renderKeycap({ ...keyDef, width: 1 }, 'h-[27px]', undefined, true)}
                    </div>
                  );
                }
                return renderKeycap(keyDef, row.heightClass);
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
