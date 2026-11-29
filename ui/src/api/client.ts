import { EngineStatus, KeymapConfig, TelemetryEvent } from '../types/keymap';

const API_BASE = '';

export async function fetchStatus(): Promise<EngineStatus> {
  const res = await fetch(`${API_BASE}/api/status`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function fetchConfig(): Promise<KeymapConfig> {
  const res = await fetch(`${API_BASE}/api/config`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function flashConfig(config: KeymapConfig): Promise<EngineStatus> {
  const res = await fetch(`${API_BASE}/api/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function toggleEngine(enabled?: boolean): Promise<EngineStatus> {
  const res = await fetch(`${API_BASE}/api/engine/toggle`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(enabled === undefined ? {} : { enabled }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function requestAccessibility(): Promise<EngineStatus> {
  const res = await fetch(`${API_BASE}/api/permissions/request`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

declare global {
  interface Window {
    __keynookEvent?: (event: TelemetryEvent) => void;
    webkit?: {
      messageHandlers?: {
        downloadFile?: { postMessage: (msg: { filename: string; content: string }) => void };
        themeChanged?: { postMessage: (theme: string) => void };
      };
    };
  }
}

export function subscribeTelemetry(
  onEvent: (event: TelemetryEvent) => void,
  onConnectionChange?: (connected: boolean) => void
): () => void {
  // Native macOS WKWebView mode: in-process direct Swift -> JS push (zero HTTP/SSE!)
  if (typeof window !== 'undefined' && window.location.protocol === 'keynook:') {
    window.__keynookEvent = onEvent;
    onConnectionChange?.(true);
    return () => {
      if (window.__keynookEvent === onEvent) {
        delete window.__keynookEvent;
      }
    };
  }

  const es = new EventSource(`${API_BASE}/api/events`);

  es.onopen = () => {
    onConnectionChange?.(true);
  };

  es.onmessage = (msg) => {
    try {
      const parsed = JSON.parse(msg.data) as TelemetryEvent;
      onEvent(parsed);
    } catch {
      // ignore keepalive comments or malformed chunks
    }
  };

  es.onerror = () => {
    onConnectionChange?.(false);
  };

  return () => {
    es.close();
  };
}
