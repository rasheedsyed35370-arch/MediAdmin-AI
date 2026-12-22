import type { ModuleKey } from '../types';

export type EnvEventPayload =
  | { type: 'page-change'; module: ModuleKey }
  | { type: 'assistant-open'; source: 'chat' | 'voice'; open: boolean }
  | { type: 'voice-state'; phase: 'idle' | 'listening' | 'processing' | 'speaking' | 'error' }
  | { type: 'assistant-response' }
  | { type: 'operation-success' };

const EVENT_NAME = 'mediadmin:env-event';

export function emitEnvEvent(payload: EnvEventPayload) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<EnvEventPayload>(EVENT_NAME, { detail: payload }));
}

export function subscribeEnvEvent(handler: (payload: EnvEventPayload) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<EnvEventPayload>;
    if (custom?.detail) handler(custom.detail);
  };
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}
