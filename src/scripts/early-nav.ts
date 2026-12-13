import { navigate } from 'astro:transitions/client';

declare global {
  interface Window {
    __earlyNav?: {
      ready: boolean;
      pending: string | null;
      externalPending: string | null;
      ctxReady: boolean;
      ctxPending: { x: number; y: number; target: EventTarget | null } | null;
      submitReady: boolean;
      submitPending: boolean;
    };
  }
}

const state = window.__earlyNav;
if (state && !state.ready) {
  state.ready = true;
  const pending = state.pending;
  state.pending = null;
  if (pending) void navigate(pending, { history: 'auto' });
}
