import { navigate } from 'astro:transitions/client';

declare global {
  interface Window {
    __earlyNav?: { ready: boolean; pending: string | null };
  }
}

const state = window.__earlyNav;
if (state && !state.ready) {
  state.ready = true;
  const pending = state.pending;
  state.pending = null;
  if (pending) void navigate(pending, { history: 'auto' });
}
