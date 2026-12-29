const LAST_PING_KEY = 'gayatri-keep-alive-day';

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/**
 * Home page: at most once a day per device, a background GET /api/keep-alive so Supabase never sits 7 days idle.
 * Waits until the page has loaded and the browser is idle, so it never competes with the site's own loading.
 */
export function scheduleKeepAlive() {
  if (typeof window === 'undefined') return () => {};
  try { if (localStorage.getItem(LAST_PING_KEY) === today()) return () => {}; } catch { /* private mode: ping anyway */ }

  let cancelled = false;
  let idleId: number | undefined;
  const ping = () => {
    if (cancelled) return;
    void fetch('/api/keep-alive', { cache: 'no-store', keepalive: true })
      .then(response => response.ok ? response.json() as Promise<{ status?: string }> : null)
      .then(body => { if (body?.status === 'active') { try { localStorage.setItem(LAST_PING_KEY, today()); } catch { /* ignore */ } } })
      .catch(() => { /* offline or blocked: try again on the next visit */ });
  };
  const whenIdle = () => {
    if (typeof window.requestIdleCallback === 'function') idleId = window.requestIdleCallback(ping, { timeout: 10_000 });
    else idleId = globalThis.setTimeout(ping, 3_000) as unknown as number;
  };
  if (document.readyState === 'complete') whenIdle();
  else window.addEventListener('load', whenIdle, { once: true });

  return () => {
    cancelled = true;
    window.removeEventListener('load', whenIdle);
    if (idleId !== undefined) {
      if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId);
      else globalThis.clearTimeout(idleId);
    }
  };
}
