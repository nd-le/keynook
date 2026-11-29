import React from 'react';
import { Activity, ShieldAlert } from 'lucide-react';
import { LayerConfig } from '../types/keymap';

interface LiveMonitorBarProps {
  connected: boolean;
  activeLayerStack: string[];
  layers: LayerConfig[];
  recentEvents: { id: number; text: string; kind: string }[];
  followLiveLayer: boolean;
  onToggleFollowLiveLayer: () => void;
}

export const LiveMonitorBar: React.FC<LiveMonitorBarProps> = ({
  connected,
  activeLayerStack,
  layers,
  recentEvents,
  followLiveLayer,
  onToggleFollowLiveLayer,
}) => {
  return (
    <footer className="mt-6 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
      <div className="flex items-center gap-2.5 flex-wrap">
        <div className="flex items-center gap-1.5">
          <Activity
            className={`w-3.5 h-3.5 ${
              connected ? 'text-[var(--kn-link)]' : 'text-[var(--text-muted)]'
            }`}
          />
          <span>Active layer:</span>
        </div>

        <div className="flex items-center gap-1.5">
          {(activeLayerStack.length > 0 ? activeLayerStack : [layers[0]?.id ?? 'main']).map((id, idx) => {
            const layer = layers.find((l) => l.id === id);
            return (
              <React.Fragment key={id}>
                {idx > 0 && <span className="text-[var(--text-muted)]">›</span>}
                <span className="px-2 py-0.5 rounded bg-[var(--bg-bar)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-primary)]">
                  {layer?.name ?? id}
                </span>
              </React.Fragment>
            );
          })}
        </div>

        {recentEvents.length > 0 && (
          <div className="hidden md:flex items-center gap-1.5 pl-2.5 border-l border-[var(--border-subtle)]">
            {recentEvents.slice(0, 5).map((ev) => (
              <span
                key={ev.id}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                  ev.kind === 'combo'
                    ? 'bg-[#2f81f7]/15 text-[var(--kn-link)] border border-[#2f81f7]/35'
                    : 'bg-[var(--bg-bar)] text-[var(--text-secondary)]'
                }`}
              >
                {ev.text}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-4 text-[11px] text-[var(--text-muted)]">
        <label className="flex items-center gap-1.5 cursor-pointer hover:text-[var(--text-primary)] transition">
          <input
            type="checkbox"
            checked={followLiveLayer}
            onChange={onToggleFollowLiveLayer}
            className="accent-[#38a8f5]"
          />
          Auto-follow active layer
        </label>

        <div className="hidden sm:flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>
            Panic Pause:{' '}
            <code className="font-mono text-[var(--text-secondary)]">L⇧+R⇧+Esc</code>
          </span>
        </div>
      </div>
    </footer>
  );
};
