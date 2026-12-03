/**
 * main.tsx — entry point.
 *
 * Per AD-15/17/18: Vite + React 18 + React Router v7 (hash mode) +
 * Tailwind v4. The hash router preserves `file://` deploy so the
 * build output can still be opened by double-click.
 *
 * Persistence (AD-29): IndexedDB via Dexie. The boot sequence MUST
 * run in this exact order:
 *
 *   1. `await ensureReady()` — opens the DB, runs the one-shot
 *      migration from `localStorage['finora:v1']`, primes the
 *      in-memory cache with the real persisted state.
 *   2. `useStore.setState({state: load()})` — RE-SYNCS the store with
 *      the cache. Without this, `useStore.state` would be the
 *      DEFAULT_STATE that `store.ts` captured at module load time
 *      (before this boot ran), and the first mutation would persist
 *      a "default-state + delta" snapshot, erasing the real data.
 *   3. `await syncEngine.init()` (V1.x cloud sync) — restores any
 *      persisted Supabase session and, if signed-in + sync enabled,
 *      pulls the cloud row + reconciles into the store BEFORE first
 *      paint. Safe to call when env vars are missing (no-ops).
 *   4. `useLockStore.init(...)` — feature-detect localStorage; if a
 *      PIN is configured AND storage is available, flip the lock
 *      flag so the root renders `<LockScreen />` instead of `<App />`.
 *   5. Mount React — Root decides which tree to render based on
 *      `useLockStore.locked`.
 *
 * Theme is applied imperatively before React mounts so the first paint
 * shows the correct palette, not a flash of the default theme.
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { ensureReady, load } from './domain/persistence';
import { useStore } from './domain/store';
import { syncEngine } from './domain/sync';
import { useLockStore } from './security';
import { hasPin, isLocalStorageAvailable } from './security/pin';
import { LockScreen } from './security/LockScreen';
import './styles/theme.css';
import './styles/app.css';

async function boot() {
  await ensureReady();

  // Re-sync the Zustand store with whatever the cache now holds.
  // Critical: store.ts evaluates at module load and captures
  // DEFAULT_STATE because ensureReady hasn't run yet. Without this
  // re-sync the first user mutation overwrites IndexedDB with the
  // default state. See AD-29.
  useStore.setState({ state: load() });

  // Cloud sync init (V1.x). Must run AFTER ensureReady() (the engine
  // reads its last-synced timestamp from IDB) and AFTER the store is
  // re-synced with the cache (so reconcile has a baseline). Restores
  // any persisted Supabase session and, if signed-in AND cloud sync
  // is enabled in Settings, performs the first pull+reconcile before
  // React mounts — the store is mutated in-place if cloud wins, so
  // no second render is needed.
  //
  // Cloud sync is best-effort: a Supabase outage or a malformed
  // session must NOT stop the app from rendering. We swallow the
  // failure and carry on with the local state — the user can still
  // use Finora offline, and the engine's own status bus reports the
  // sync problem in Settings.
  try {
    await syncEngine.init();
  } catch (err) {
    console.error('[finora/boot] sync init failed; continuing without cloud sync.', err);
  }

  // Decide whether to render the lock screen. If localStorage is
  // unavailable (private mode / storage full), skip the PIN
  // feature entirely — the SecuritySection surfaces a muted copy
  // explaining why. Otherwise locked=true iff a PIN is configured.
  const storageDisabled = !isLocalStorageAvailable();
  const locked = !storageDisabled && hasPin();
  useLockStore.getState().init({ locked, storageDisabled });

  const root = document.getElementById('root');
  if (!root) throw new Error('No #root element found');

  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <Root />
    </React.StrictMode>,
  );
}

/**
 * Root — render-time branch. When `locked`, only the LockScreen is
 * mounted and the entire app tree (router + screens) is not in the
 * React tree at all. No navigation, no other surface reachable.
 * When `locked` flips false (successful unlock OR no PIN configured),
 * the full App mounts on the next render.
 */
function Root() {
  const locked = useLockStore(s => s.locked);
  if (locked) return <LockScreen />;
  return <App />;
}

/**
 * Boot failure fallback.
 *
 * Without this, ANY rejection inside `boot()` leaves the page as a
 * blank dark rectangle: the background paints, React never mounts,
 * and the only trace is a rejected promise the browser logs but
 * nobody reads. We render a visible notice instead, so a broken boot
 * is self-diagnosing rather than a mystery blank screen.
 *
 * The message is deliberately generic — the underlying error can be
 * anything from a blocked IndexedDB to a corrupt state blob, and the
 * raw text is only useful in the console, which we also log.
 */
function renderBootFailure(err: unknown) {
  console.error('[finora/boot] failed to start.', err);
  const root = document.getElementById('root');
  if (!root) return;
  const detail = err instanceof Error ? err.message : String(err);
  root.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.style.cssText =
    'min-height:100vh;display:flex;align-items:center;justify-content:center;'
    + 'padding:24px;background:var(--bg, #0d1512);color:var(--ink, #e8f0ec);'
    + "font-family:var(--font-app, ui-monospace, monospace);";
  const box = document.createElement('div');
  box.style.cssText = 'max-width:520px;text-align:center;line-height:1.6;';
  const h = document.createElement('h1');
  h.textContent = 'Finora could not start';
  h.style.cssText = 'font-size:18px;margin:0 0 12px;';
  const p = document.createElement('p');
  p.textContent =
    'Something went wrong while loading your data. Reloading the page usually fixes it. '
    + 'If it keeps happening, clearing this site\'s data in your browser will reset Finora.';
  p.style.cssText = 'font-size:13px;opacity:.75;margin:0 0 16px;';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Reload';
  btn.style.cssText =
    'font:inherit;font-size:13px;padding:8px 18px;border-radius:8px;cursor:pointer;'
    + 'border:1px solid var(--border, #2c3a35);background:var(--surface, #16211d);color:inherit;';
  btn.addEventListener('click', () => window.location.reload());
  const detailEl = document.createElement('pre');
  detailEl.textContent = detail;
  detailEl.style.cssText =
    'margin:16px 0 0;font-size:11px;opacity:.45;white-space:pre-wrap;word-break:break-word;';
  box.append(h, p, btn, detailEl);
  wrap.appendChild(box);
  root.appendChild(wrap);
}

void boot().catch(renderBootFailure);