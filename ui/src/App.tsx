import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import {
  ComboConfig,
  EngineStatus,
  KeyAction,
  KeyBinding,
  KeymapConfig,
  LayerConfig,
  TelemetryEvent,
} from './types/keymap';
import {
  createCleanPassThroughPreset,
  createHomeRowModsPreset,
  createStarterPreset,
  exportKanataKbd,
} from './data/presets';
import { ALL_PHYSICAL_KEY_IDS, getPhysicalKeyName } from './data/macbookLayout';
import {
  fetchConfig,
  fetchStatus,
  flashConfig,
  requestAccessibility,
  subscribeTelemetry,
  toggleEngine,
} from './api/client';
import { TopBar } from './components/TopBar';
import { LayerBar } from './components/LayerBar';
import { KeyboardView } from './components/KeyboardView';
import { KeyPopover } from './components/KeyPopover';
import { RightDrawer, RightDrawerMode } from './components/RightDrawer';
import { LiveMonitorBar } from './components/LiveMonitorBar';

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('keynook-theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    const html = document.documentElement;
    html.classList.remove('dark', 'light');
    html.classList.add(theme);
    localStorage.setItem('keynook-theme', theme);
    window.webkit?.messageHandlers?.themeChanged?.postMessage(theme);
  }, [theme]);

  const [config, setConfig] = useState<KeymapConfig>(() => createStarterPreset());
  const [lastFlashedJson, setLastFlashedJson] = useState<string>('');
  const [status, setStatus] = useState<EngineStatus | null>(null);
  const [connected, setConnected] = useState(false);

  const [selectedLayerId, setSelectedLayerId] = useState<string>('main');
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null);
  const [selectedKeyRect, setSelectedKeyRect] = useState<DOMRect | null>(null);
  const [changingSlot, setChangingSlot] = useState<'tap' | 'hold' | null>(null);
  const [drawerMode, setDrawerMode] = useState<RightDrawerMode>('closed');

  // Toolbar Modes
  const [swapMode, setSwapMode] = useState(false);
  const [swapSourceKeyId, setSwapSourceKeyId] = useState<string | null>(null);
  const [paintColor, setPaintColor] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  // Combos state
  const [editingComboId, setEditingComboId] = useState<string | null>(null);
  const [hoveredCombo, setHoveredCombo] = useState<ComboConfig | null>(null);
  const [layerBeforeComboHover, setLayerBeforeComboHover] = useState<string | null>(null);
  const [clipboardBinding, setClipboardBinding] = useState<KeyBinding | null>(null);

  // Live telemetry
  const [pressedKeys, setPressedKeys] = useState<Set<string>>(() => new Set());
  const [liveLayerStack, setLiveLayerStack] = useState<string[]>(['main']);
  const [followLiveLayer, setFollowLiveLayer] = useState(false);
  const [recentEvents, setRecentEvents] = useState<{ id: number; text: string; kind: string }[]>([]);
  const [liveTrackpadTouch, setLiveTrackpadTouch] = useState<{
    x: number;
    y: number;
    size: number;
    zone?: string;
    touching: boolean;
  } | null>(null);

  const [flashing, setFlashing] = useState(false);
  const [flashSuccess, setFlashSuccess] = useState(false);
  const eventSeqRef = useRef(1);
  const followLiveLayerRef = useRef(followLiveLayer);
  followLiveLayerRef.current = followLiveLayer;

  // Initial fetch from native Swift engine
  useEffect(() => {
    let active = true;
    const loadFromEngine = async () => {
      try {
        const [cfg, st] = await Promise.all([fetchConfig(), fetchStatus()]);
        if (!active) return;
        setConfig(cfg);
        setLastFlashedJson(JSON.stringify(cfg));
        setSelectedLayerId(cfg.layers[0]?.id ?? 'main');
        setStatus(st);
        setLiveLayerStack(st.activeLayerStack);
        setConnected(true);
      } catch {
        if (!active) return;
        setConnected(false);
      }
    };
    loadFromEngine();

    const interval = setInterval(async () => {
      if (document.hidden || !document.hasFocus()) return;
      try {
        const st = await fetchStatus();
        if (!active) return;
        setStatus(st);
        setConnected(true);
      } catch {
        if (!active) return;
        setConnected(false);
      }
    }, 3000);

    const handleFocus = async () => {
      try {
        const st = await fetchStatus();
        if (!active) return;
        setStatus(st);
        setConnected(true);
      } catch {}
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  // SSE Live Telemetry
  useEffect(() => {
    const unsubscribe = subscribeTelemetry(
      (ev: TelemetryEvent) => {
        if (ev.kind === 'trackpad') {
          setLiveTrackpadTouch(
            ev.trackpadTouching
              ? {
                  x: ev.trackpadX ?? 0,
                  y: ev.trackpadY ?? 0,
                  size: ev.trackpadSize ?? 0,
                  zone: ev.trackpadZone,
                  touching: true,
                }
              : null
          );
          return;
        }
        if (ev.kind === 'key' && ev.keyId) {
          const kid = ev.keyId;
          setPressedKeys((prev) => {
            const next = new Set(prev);
            if (ev.pressed) next.add(kid);
            else next.delete(kid);
            return next;
          });
          if (ev.pressed) {
            const seq = eventSeqRef.current++;
            setRecentEvents((prev) => [
              { id: seq, text: getPhysicalKeyName(kid), kind: 'key' },
              ...prev.slice(0, 7),
            ]);
          }
        } else if (ev.kind === 'layer') {
          if (ev.layerStack) setLiveLayerStack(ev.layerStack);
          if (ev.layerId) {
            setStatus((prev) =>
              prev
                ? {
                    ...prev,
                    activeLayerId: ev.layerId!,
                    activeLayerName: ev.layerName ?? prev.activeLayerName,
                    activeLayerColor: ev.layerColor ?? prev.activeLayerColor,
                    activeLayerStack: ev.layerStack ?? prev.activeLayerStack,
                  }
                : prev
            );
            if (followLiveLayerRef.current) {
              setSelectedLayerId(ev.layerId);
            }
          }
        } else if (ev.kind === 'combo' && ev.comboName) {
          const seq = eventSeqRef.current++;
          setRecentEvents((prev) => [
            { id: seq, text: `⚡ ${ev.comboName}`, kind: 'combo' },
            ...prev.slice(0, 7),
          ]);
        } else if (ev.kind === 'status' && typeof ev.enabled === 'boolean') {
          setStatus((prev) => (prev ? { ...prev, enabled: ev.enabled! } : prev));
        }
      },
      (isConnected) => setConnected(isConnected)
    );
    return unsubscribe;
  }, []);

  const selectedLayer = useMemo(
    () => config.layers.find((l) => l.id === selectedLayerId) ?? config.layers[0],
    [config.layers, selectedLayerId]
  );

  const hasUnsavedChanges = useMemo(() => {
    if (!lastFlashedJson) return false;
    return JSON.stringify(config) !== lastFlashedJson;
  }, [config, lastFlashedJson]);

  const handleFlash = useCallback(async () => {
    setFlashing(true);
    try {
      const nextStatus = await flashConfig(config);
      setStatus(nextStatus);
      setLastFlashedJson(JSON.stringify(config));
      setConnected(true);
      setFlashSuccess(true);
      setTimeout(() => setFlashSuccess(false), 1800);
    } catch (err) {
      alert(
        `Could not save layout to Keynook.\n\nError: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    } finally {
      setFlashing(false);
    }
  }, [config]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleFlash();
      }
      if (e.key === 'Escape') {
        if (drawerMode !== 'closed') {
          setDrawerMode('closed');
          setChangingSlot(null);
          setEditingComboId(null);
          setHoveredCombo(null);
        } else if (selectedKeyId) {
          setSelectedKeyId(null);
          setSelectedKeyRect(null);
          setChangingSlot(null);
        }
        setSwapMode(false);
        setSwapSourceKeyId(null);
        setPaintColor(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleFlash, drawerMode, selectedKeyId]);

  // Layer CRUD
  const handleAddLayer = () => {
    const nextIdx = config.layers.length;
    const id = `layer_${Date.now().toString(36)}`;
    const keys: Record<string, KeyBinding> = {};
    for (const k of ALL_PHYSICAL_KEY_IDS) {
      keys[k] = { tap: { type: 'transparent' } };
    }
    const newLayer: LayerConfig = {
      id,
      name: `Layer ${nextIdx}`,
      color: '#38a8f5',
      keys,
    };
    setConfig((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedLayerId(id);
  };

  const handleRenameLayer = (id: string, name: string) => {
    setConfig((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => (l.id === id ? { ...l, name } : l)),
    }));
  };

  const handleDuplicateLayer = (id: string) => {
    const src = config.layers.find((l) => l.id === id);
    if (!src) return;
    const copy: LayerConfig = {
      ...JSON.parse(JSON.stringify(src)),
      id: `layer_${Date.now().toString(36)}`,
      name: `${src.name} Copy`,
    };
    setConfig((prev) => ({ ...prev, layers: [...prev.layers, copy] }));
    setSelectedLayerId(copy.id);
  };

  const handleDeleteLayer = (id: string) => {
    if (config.layers.length <= 1 || config.layers[0].id === id) return;
    setConfig((prev) => ({
      ...prev,
      layers: prev.layers.filter((l) => l.id !== id),
    }));
    if (selectedLayerId === id) {
      setSelectedLayerId(config.layers[0].id);
    }
  };

  // Key Binding Updates
  const updateKeyBinding = (keyId: string, binding: KeyBinding) => {
    setConfig((prev) => ({
      ...prev,
      layers: prev.layers.map((l) =>
        l.id === selectedLayer.id ? { ...l, keys: { ...l.keys, [keyId]: binding } } : l
      ),
    }));
  };

  const selectedBinding: KeyBinding | null = useMemo(() => {
    if (!selectedKeyId) return null;
    const isBase = selectedLayer.id === config.layers[0].id;
    return (
      selectedLayer.keys[selectedKeyId] ?? {
        tap: isBase ? { type: 'key', key: selectedKeyId } : { type: 'transparent' },
      }
    );
  }, [selectedKeyId, selectedLayer, config.layers]);

  const handleClearSlot = (slot: 'tap' | 'hold') => {
    if (!selectedKeyId || !selectedBinding) return;
    if (slot === 'hold') {
      const next = { ...selectedBinding };
      delete next.hold;
      updateKeyBinding(selectedKeyId, next);
      if (changingSlot === 'hold') setChangingSlot(null);
    } else {
      updateKeyBinding(selectedKeyId, {
        ...selectedBinding,
        tap: { type: 'transparent' },
      });
    }
  };

  const handleResetSelectedKey = () => {
    if (!selectedKeyId) return;
    const isBase = selectedLayer.id === config.layers[0].id;
    updateKeyBinding(selectedKeyId, {
      tap: isBase ? { type: 'key', key: selectedKeyId } : { type: 'transparent' },
    });
  };

  // Combos
  const handleAddCombo = () => {
    const newCombo: ComboConfig = {
      id: `combo_${Date.now().toString(36)}`,
      name: 'new combo',
      keys: [],
      action: { type: 'key', key: 'escape' },
      layerIds: [selectedLayer.id],
      timeoutMs: config.settings.comboTermMs,
      enabled: true,
    };
    setConfig((prev) => ({ ...prev, combos: [...prev.combos, newCombo] }));
    setEditingComboId(newCombo.id);
    setSelectedKeyId(null);
    setDrawerMode('combos');
  };

  const handleUpdateCombo = (updated: ComboConfig) => {
    setConfig((prev) => ({
      ...prev,
      combos: prev.combos.map((c) => (c.id === updated.id ? updated : c)),
    }));
  };

  const handleDeleteCombo = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      combos: prev.combos.filter((c) => c.id !== id),
    }));
    if (editingComboId === id) setEditingComboId(null);
  };

  // Combo Hover Preview: temporarily switch layer to show combo keys in bright blue
  const handleHoverCombo = (combo: ComboConfig | null) => {
    setHoveredCombo(combo);
    if (combo) {
      if (combo.layerIds && combo.layerIds.length > 0 && !combo.layerIds.includes(selectedLayerId)) {
        if (!layerBeforeComboHover) setLayerBeforeComboHover(selectedLayerId);
        setSelectedLayerId(combo.layerIds[0]);
      }
    } else if (layerBeforeComboHover) {
      setSelectedLayerId(layerBeforeComboHover);
      setLayerBeforeComboHover(null);
    }
  };

  // Main Keyboard Key Click Handler
  const comboPickMode = drawerMode === 'combos' && editingComboId !== null;
  const editingCombo = comboPickMode
    ? config.combos.find((c) => c.id === editingComboId) ?? null
    : null;

  const handleKeyClick = (keyId: string, anchorRect: DOMRect) => {
    // 1. Paint Color Mode
    if (paintColor !== null) {
      const cur = selectedLayer.keys[keyId] ?? { tap: { type: 'transparent' } };
      updateKeyBinding(keyId, { ...cur, color: paintColor || undefined });
      return;
    }

    // 2. Swap Keys Mode
    if (swapMode) {
      if (!swapSourceKeyId) {
        setSwapSourceKeyId(keyId);
      } else if (swapSourceKeyId === keyId) {
        setSwapSourceKeyId(null);
      } else {
        const a = selectedLayer.keys[swapSourceKeyId] ?? { tap: { type: 'transparent' } };
        const b = selectedLayer.keys[keyId] ?? { tap: { type: 'transparent' } };
        setConfig((prev) => ({
          ...prev,
          layers: prev.layers.map((l) =>
            l.id === selectedLayer.id
              ? { ...l, keys: { ...l.keys, [swapSourceKeyId]: b, [keyId]: a } }
              : l
          ),
        }));
        setSwapSourceKeyId(null);
      }
      return;
    }

    // 3. Combo Pick Mode
    if (comboPickMode && editingCombo) {
      const exists = editingCombo.keys.includes(keyId);
      const nextKeys = exists
        ? editingCombo.keys.filter((k) => k !== keyId)
        : editingCombo.keys.length < 4
        ? [...editingCombo.keys, keyId]
        : editingCombo.keys;
      handleUpdateCombo({ ...editingCombo, keys: nextKeys });
      return;
    }

    // 4. Standard Key Popover Selection (anchored directly to clicked key)
    if (selectedKeyId === keyId) {
      setSelectedKeyId(null);
      setSelectedKeyRect(null);
      setChangingSlot(null);
      if (drawerMode === 'picker') setDrawerMode('closed');
    } else {
      setSelectedKeyId(keyId);
      setSelectedKeyRect(anchorRect);
      setChangingSlot(null);
      if (drawerMode === 'picker') setDrawerMode('closed');
    }
  };

  const handleLoadPreset = (preset: 'starter' | 'hrm' | 'clean') => {
    const next =
      preset === 'starter'
        ? createStarterPreset()
        : preset === 'hrm'
        ? createHomeRowModsPreset()
        : createCleanPassThroughPreset();
    setConfig(next);
    setSelectedLayerId(next.layers[0].id);
    setSelectedKeyId(null);
    setEditingComboId(null);
    setDrawerMode('closed');
  };

  const downloadFile = (filename: string, content: string, mime: string) => {
    if (window.webkit?.messageHandlers?.downloadFile) {
      window.webkit.messageHandlers.downloadFile.postMessage({ filename, content });
      return;
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const highlightedComboKeys = useMemo(() => {
    if (hoveredCombo) return new Set(hoveredCombo.keys);
    return undefined;
  }, [hoveredCombo]);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <TopBar
        config={config}
        status={status}
        connected={connected}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onRenameConfig={(name) => setConfig((prev) => ({ ...prev, name }))}
        onToggleEngine={async () => {
          try {
            setStatus(await toggleEngine());
          } catch {}
        }}
        onRequestPermission={async () => {
          try {
            setStatus(await requestAccessibility());
          } catch {}
        }}
        onLoadPreset={handleLoadPreset}
        onImportJson={(imported, summary) => {
          setConfig(imported);
          setSelectedLayerId(imported.layers[0]?.id ?? 'main');
          setSelectedKeyId(null);
          setSelectedKeyRect(null);
          setDrawerMode('closed');
          if (summary) {
            setImportNotice(summary);
            window.setTimeout(() => setImportNotice(null), 5000);
          }
        }}
        onExportJson={() =>
          downloadFile(
            `${config.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.keynook.json`,
            JSON.stringify(config, null, 2),
            'application/json'
          )
        }
        onExportKanata={() =>
          downloadFile(
            `${config.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.kbd`,
            exportKanataKbd(config),
            'text/plain'
          )
        }
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-5 pb-8">
        <LayerBar
          layers={config.layers}
          selectedLayerId={selectedLayer.id}
          liveActiveLayerId={status?.activeLayerId}
          comboCount={config.combos.filter((c) => c.enabled).length}
          swapMode={swapMode}
          combosOpen={drawerMode === 'combos'}
          settingsOpen={drawerMode === 'settings'}
          paintColor={paintColor}
          onSelectLayer={(id) => {
            setSelectedLayerId(id);
            setLayerBeforeComboHover(null);
            setSwapSourceKeyId(null);
          }}
          onAddLayer={handleAddLayer}
          onRenameLayer={handleRenameLayer}
          onDuplicateLayer={handleDuplicateLayer}
          onDeleteLayer={handleDeleteLayer}
          onToggleSwapMode={() => {
            setSwapMode((v) => !v);
            setSwapSourceKeyId(null);
            setPaintColor(null);
            setSelectedKeyId(null);
          }}
          onToggleCombos={() => {
            setDrawerMode((m) => (m === 'combos' ? 'closed' : 'combos'));
            setSelectedKeyId(null);
            setChangingSlot(null);
            setEditingComboId(null);
            setSwapMode(false);
          }}
          onToggleSettings={() => {
            setDrawerMode((m) => (m === 'settings' ? 'closed' : 'settings'));
            setSelectedKeyId(null);
            setChangingSlot(null);
          }}
          onSelectPaintColor={(hex) => {
            setPaintColor(hex);
            if (hex !== null) {
              setSwapMode(false);
              setSelectedKeyId(null);
            }
          }}
        />

        {/* Rock-steady MacBook Keyboard (NEVER shifts when popover or right drawer opens!) */}
        <div className="w-full">
          <KeyboardView
            layers={config.layers}
            selectedLayer={selectedLayer}
            combos={config.combos}
            selectedKeyId={selectedKeyId}
            pressedKeys={pressedKeys}
            highlightedComboKeys={highlightedComboKeys}
            comboPickMode={comboPickMode}
            pickedComboKeys={editingCombo?.keys ?? []}
            swapSourceKeyId={swapSourceKeyId}
            onKeyClick={handleKeyClick}
          />

          {/* Centered Primary Action Button */}
          <div className="mt-7 flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={handleFlash}
              disabled={flashing}
              style={{
                backgroundColor: flashSuccess ? '#15803d' : 'var(--kn-gold)',
              }}
              className="px-7 py-2.5 rounded text-sm font-medium text-white hover:brightness-110 transition cursor-pointer shadow-md flex items-center gap-2"
            >
              {flashSuccess ? (
                <>
                  <Check className="w-4 h-4" />
                  Flashed to MacBook
                </>
              ) : flashing ? (
                'Flashing...'
              ) : hasUnsavedChanges ? (
                'Flash this layout •'
              ) : (
                'Flash this layout'
              )}
            </button>
            <span className="text-[11px] text-[var(--text-muted)]">
              Saves and hot-reloads live on your MacBook (<code className="font-mono">⌘S</code>)
            </span>
          </div>
        </div>

        {/* Click-outside backdrop when floating key popover is open */}
        {selectedKeyId && selectedBinding && !comboPickMode && (
          <>
            <div
              className="fixed inset-0 z-20"
              onClick={() => {
                setSelectedKeyId(null);
                setSelectedKeyRect(null);
                setChangingSlot(null);
                if (drawerMode === 'picker') setDrawerMode('closed');
              }}
            />
            <KeyPopover
              physicalKeyId={selectedKeyId}
              anchorRect={selectedKeyRect}
              binding={selectedBinding}
              layers={config.layers}
              changingSlot={changingSlot}
              clipboardBinding={clipboardBinding}
              onStartChangeSlot={(slot) => {
                setChangingSlot(slot);
                setDrawerMode('picker');
              }}
              onClearSlot={handleClearSlot}
              onUpdateBinding={(b) => updateKeyBinding(selectedKeyId, b)}
              onCopyBinding={() =>
                setClipboardBinding(JSON.parse(JSON.stringify(selectedBinding)))
              }
              onPasteBinding={() => {
                if (clipboardBinding) {
                  updateKeyBinding(
                    selectedKeyId,
                    JSON.parse(JSON.stringify(clipboardBinding))
                  );
                }
              }}
              onResetKey={handleResetSelectedKey}
              onClose={() => {
                setSelectedKeyId(null);
                setSelectedKeyRect(null);
                setChangingSlot(null);
                if (drawerMode === 'picker') setDrawerMode('closed');
              }}
            />
          </>
        )}

        {/* Layer 2: Fixed Right-Side Overlay Drawer (Key Picker / Combos / Settings) */}
        <RightDrawer
            mode={drawerMode}
            layers={config.layers}
            selectedLayerId={selectedLayer.id}
            pickerSlotLabel={
              changingSlot === 'hold'
                ? 'WHEN HELD'
                : changingSlot === 'tap'
                ? 'WHEN TAPPED'
                : undefined
            }
            pickerAction={
              changingSlot === 'hold'
                ? selectedBinding?.hold
                : selectedBinding?.tap
            }
            onSelectPickerAction={(action: KeyAction) => {
              if (!selectedKeyId || !selectedBinding || !changingSlot) return;
              const prevAction = changingSlot === 'hold' ? selectedBinding.hold : selectedBinding.tap;
              const isModifierOnlyEdit =
                prevAction?.type === 'key' &&
                action.type === 'key' &&
                prevAction.key === action.key;

              if (changingSlot === 'hold') {
                updateKeyBinding(selectedKeyId, { ...selectedBinding, hold: action });
              } else {
                updateKeyBinding(selectedKeyId, { ...selectedBinding, tap: action });
              }

              // Close the action picker automatically after picking a new action so the flow stays snappy
              if (!isModifierOnlyEdit) {
                setDrawerMode('closed');
                setChangingSlot(null);
              }
            }}
            combos={config.combos}
            editingComboId={editingComboId}
            onSelectEditCombo={setEditingComboId}
            onHoverCombo={handleHoverCombo}
            onAddCombo={handleAddCombo}
            onUpdateCombo={handleUpdateCombo}
            onDeleteCombo={handleDeleteCombo}
            settings={config.settings}
            keyboards={status?.keyboards ?? []}
            liveTrackpadTouch={liveTrackpadTouch}
            onChangeSettings={(settings) =>
              setConfig((prev) => ({ ...prev, settings }))
            }
            onClose={() => {
              setDrawerMode('closed');
              setChangingSlot(null);
              setEditingComboId(null);
              setHoveredCombo(null);
            }}
          />

        <LiveMonitorBar
          connected={connected}
          activeLayerStack={liveLayerStack}
          layers={config.layers}
          recentEvents={recentEvents}
          followLiveLayer={followLiveLayer}
          onToggleFollowLiveLayer={() => setFollowLiveLayer((v) => !v)}
        />
      </main>

      {importNotice && (
        <div
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[var(--bg-panel)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] flex items-center gap-2.5"
          style={{ boxShadow: 'var(--popover-shadow)' }}
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          <span>{importNotice}</span>
          <button
            type="button"
            onClick={() => setImportNotice(null)}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] ml-1 cursor-pointer"
            aria-label="Dismiss import notice"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
