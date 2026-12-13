/**
 * localStorage / sessionStorage that never throws. Private windows, strict privacy settings, full storage and
 * server rendering all make direct access throw, which used to crash the whole page. Reads then return null and
 * writes are skipped, so the app keeps working without the saved value.
 */
type SafeStorage = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };

function wrap(pick: () => Storage): SafeStorage {
  const store = () => { try { return typeof window === 'undefined' ? null : pick(); } catch { return null; } };
  return {
    getItem(key) { try { return store()?.getItem(key) ?? null; } catch { return null; } },
    setItem(key, value) { try { store()?.setItem(key, value); } catch { /* storage blocked or full */ } },
    removeItem(key) { try { store()?.removeItem(key); } catch { /* storage blocked */ } },
  };
}

export const safeLocal = wrap(() => window.localStorage);
export const safeSession = wrap(() => window.sessionStorage);

/** JSON.parse that returns the fallback instead of throwing on missing or corrupted saved data. */
export function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}
