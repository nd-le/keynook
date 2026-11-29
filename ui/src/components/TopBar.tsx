import React, { useRef, useState } from 'react';
import {
  Sun,
  Moon,
  Download,
  Upload,
  ShieldAlert,
  ChevronDown,
  FileCode2,
} from 'lucide-react';
import { EngineStatus, KeymapConfig } from '../types/keymap';
import { parseImportedLayout } from '../utils/importers';

interface TopBarProps {
  config: KeymapConfig;
  status: EngineStatus | null;
  connected: boolean;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onRenameConfig: (name: string) => void;
  onToggleEngine: () => void;
  onRequestPermission: () => void;
  onLoadPreset: (preset: 'starter' | 'hrm' | 'clean') => void;
  onImportJson: (cfg: KeymapConfig, summary?: string) => void;
  onExportJson: () => void;
  onExportKanata: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  config,
  status,
  connected,
  theme,
  onToggleTheme,
  onRenameConfig,
  onToggleEngine,
  onRequestPermission,
  onLoadPreset,
  onImportJson,
  onExportJson,
  onExportKanata,
}) => {
  const [presetOpen, setPresetOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const result = parseImportedLayout(String(reader.result), file.name);
        onImportJson(result.config, result.summary);
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Could not import layout file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const needsAccessibility = status && !status.accessibilityGranted;
  const isEngineRunning = status?.enabled && status?.eventTapActive;

  return (
    <header className="max-w-[1440px] w-full mx-auto px-5 pt-4 pb-2 flex flex-wrap items-center justify-between gap-3">
      {/* Left: Auto-sized Layout Title (fits exact text width, no extra dead space) */}
      <div className="flex items-center min-w-0">
        <div className="inline-grid items-center max-w-[320px]">
          <span
            aria-hidden="true"
            className="col-start-1 row-start-1 invisible whitespace-pre px-1.5 py-0.5 text-[26px] font-normal tracking-tight"
          >
            {config.name || 'Untitled'}
          </span>
          <input
            type="text"
            value={config.name}
            onChange={(e) => onRenameConfig(e.target.value)}
            aria-label="Layout name"
            placeholder="Untitled"
            className="col-start-1 row-start-1 w-full min-w-[4ch] bg-transparent hover:bg-[var(--bg-input)] focus:bg-[var(--bg-input)] border border-transparent focus:border-[var(--kn-link)] rounded px-1.5 py-0.5 text-[26px] font-normal tracking-tight text-[var(--text-primary)] outline-none transition"
          />
        </div>
      </div>

      {/* Right: Engine Live Status + Layouts + Export + Dark/Light Mode */}
      <div className="flex items-center gap-2">
        {connected && status ? (
          needsAccessibility ? (
            <button
              type="button"
              onClick={onRequestPermission}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-400 text-xs font-medium transition cursor-pointer"
              title="macOS requires Accessibility permission to remap keys"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Grant Accessibility
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleEngine}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                isEngineRunning
                  ? 'bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-400'
                  : 'bg-[var(--bg-bar)] hover:bg-[var(--bg-key-hover)] text-[var(--text-muted)]'
              }`}
              title={isEngineRunning ? 'Click to pause remapping (or L⇧+R⇧+Esc)' : 'Click to resume remapping'}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isEngineRunning ? 'bg-emerald-400' : 'bg-[var(--text-muted)]'
                }`}
              />
              {isEngineRunning ? 'Live' : 'Paused'}
            </button>
          )
        ) : (
          <div
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-bar)] text-[var(--text-muted)] text-xs"
            title="Keynook engine offline"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-muted)]" />
            Offline
          </div>
        )}

        {/* Layouts */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setPresetOpen((v) => !v);
              setImportOpen(false);
              setExportOpen(false);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[var(--bg-bar)] hover:bg-[var(--bg-key-hover)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
          >
            Layouts
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>

          {presetOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setPresetOpen(false)} />
              <div
                className="absolute right-0 mt-1.5 w-64 rounded bg-[var(--bg-panel)] border border-[var(--border-strong)] p-1 z-50"
                style={{ boxShadow: 'var(--popover-shadow)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    onLoadPreset('starter');
                    setPresetOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded hover:bg-[var(--bg-input)] transition cursor-pointer"
                >
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Cozy Starter Layout
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Main, Symbols, Nav+Mouse + J+K Esc combo
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLoadPreset('hrm');
                    setPresetOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded hover:bg-[var(--bg-input)] transition cursor-pointer"
                >
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Home-Row Mods (CAGS)
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Adds Ctrl / Opt / Cmd / Shift on ASDF / JKL;
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLoadPreset('clean');
                    setPresetOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded hover:bg-[var(--bg-input)] transition cursor-pointer"
                >
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Clean MacBook Default
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Blank pass-through Main layer
                  </div>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Import (Keynook, QMK / VIA / Oryx, Karabiner-Elements) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setImportOpen((v) => !v);
              setExportOpen(false);
              setPresetOpen(false);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[var(--bg-bar)] hover:bg-[var(--bg-key-hover)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 opacity-80" />
            Import
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>

          {importOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setImportOpen(false)} />
              <div
                className="absolute right-0 mt-1.5 w-64 rounded bg-[var(--bg-panel)] border border-[var(--border-strong)] p-1 z-50"
                style={{ boxShadow: 'var(--popover-shadow)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    fileInputRef.current?.click();
                    setImportOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded hover:bg-[var(--bg-input)] transition cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <Upload className="w-3.5 h-3.5 text-[var(--kn-link)]" />
                    QMK / VIA / Oryx
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] pl-5">
                    Import QMK .json or keymap.c
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    fileInputRef.current?.click();
                    setImportOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded hover:bg-[var(--bg-input)] transition cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <Upload className="w-3.5 h-3.5 text-amber-500" />
                    Karabiner-Elements
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] pl-5">
                    Import karabiner.json or rule JSON
                  </div>
                </button>
                <div className="my-1 border-t border-[var(--border-subtle)]" />
                <button
                  type="button"
                  onClick={() => {
                    fileInputRef.current?.click();
                    setImportOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded hover:bg-[var(--bg-input)] transition cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <Upload className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    Keynook JSON
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] pl-5">
                    Restore a saved .keynook.json
                  </div>
                </button>
              </div>
            </>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.c,application/json,text/plain"
            onChange={handleFileImport}
            className="hidden"
          />
        </div>

        {/* Export */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setExportOpen((v) => !v);
              setImportOpen(false);
              setPresetOpen(false);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[var(--bg-bar)] hover:bg-[var(--bg-key-hover)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 opacity-80" />
            Export
            <ChevronDown className="w-3 h-3 opacity-70" />
          </button>

          {exportOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setExportOpen(false)} />
              <div
                className="absolute right-0 mt-1.5 w-48 rounded bg-[var(--bg-panel)] border border-[var(--border-strong)] p-1 z-50"
                style={{ boxShadow: 'var(--popover-shadow)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    onExportJson();
                    setExportOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded hover:bg-[var(--bg-input)] text-xs text-[var(--text-primary)] transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--kn-link)]" />
                  Export JSON
                </button>
                <div className="my-1 border-t border-[var(--border-subtle)]" />
                <button
                  type="button"
                  onClick={() => {
                    onExportKanata();
                    setExportOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded hover:bg-[var(--bg-input)] text-xs text-[var(--text-primary)] transition cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-amber-500" />
                  Export Kanata (.kbd)
                </button>
              </div>
            </>
          )}
        </div>

        {/* Dark / Light Theme Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle dark and light mode"
          className="p-1.5 rounded bg-[var(--bg-bar)] hover:bg-[var(--bg-key-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};
