/**
 * Supabase session storage that writes to localStorage AND first-party cookies. Some in-app / private browsers
 * clear or block localStorage between page loads, which sent members back to the login page in a loop; the cookie
 * copy restores the session in that case (and the other way round). Cookies are chunked to stay under 4 KB each.
 */
/** Encoded bytes per cookie (browsers allow ~4096 per cookie including name and attributes). */
const CHUNK = 3000;
/** Larger sessions stay in localStorage only, so request headers never grow past ~8 KB. */
const MAX_CHUNKS = 3;
const MAX_AGE = 60 * 60 * 24 * 400;

const hasDom = () => typeof document !== 'undefined';
const cookieName = (key: string, index: number) => `${key.replace(/[^A-Za-z0-9_-]/g, '_')}.${index}`;

/** Raw (still URI-encoded) cookie value. */
function readCookie(name: string) {
  const match = document.cookie.split('; ').find(part => part.startsWith(`${name}=`));
  return match ? match.slice(name.length + 1) : null;
}

function writeCookie(name: string, encodedValue: string, maxAge: number) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${encodedValue}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

function getCookieValue(key: string) {
  const parts: string[] = [];
  for (let i = 0; i < MAX_CHUNKS; i++) {
    const part = readCookie(cookieName(key, i));
    if (part === null || part === '') break;
    parts.push(part);
  }
  if (!parts.length) return null;
  try { return decodeURIComponent(parts.join('')); } catch { return null; }
}

function removeCookieValue(key: string) {
  for (let i = 0; i < MAX_CHUNKS; i++) writeCookie(cookieName(key, i), '', 0);
}

/** Splits the encoded text without cutting a %XX escape in half. */
export function encodedChunks(value: string, size = CHUNK) {
  const encoded = encodeURIComponent(value);
  const chunks: string[] = [];
  let offset = 0;
  while (offset < encoded.length) {
    let end = Math.min(offset + size, encoded.length);
    if (end < encoded.length) {
      const escape = encoded.lastIndexOf('%', end - 1);
      if (escape > end - 3) end = escape;
    }
    chunks.push(encoded.slice(offset, end));
    offset = end;
  }
  return chunks;
}

function setCookieValue(key: string, value: string) {
  removeCookieValue(key);
  const chunks = encodedChunks(value);
  // Too large for cookies: localStorage alone keeps it (never write a half session).
  if (chunks.length > MAX_CHUNKS) return;
  chunks.forEach((chunk, index) => writeCookie(cookieName(key, index), chunk, MAX_AGE));
}

function local() {
  try { return window.localStorage; } catch { return null; }
}

export const dualSessionStorage = {
  getItem(key: string): string | null {
    if (!hasDom()) return null;
    let stored: string | null = null;
    try { stored = local()?.getItem(key) ?? null; } catch { stored = null; }
    if (stored !== null) return stored;
    try {
      const fromCookie = getCookieValue(key);
      // Put the rescued session back into localStorage for the next read.
      if (fromCookie !== null) { try { local()?.setItem(key, fromCookie); } catch { /* blocked */ } }
      return fromCookie;
    } catch { return null; }
  },
  setItem(key: string, value: string) {
    if (!hasDom()) return;
    try { local()?.setItem(key, value); } catch { /* blocked: the cookie copy still works */ }
    try { setCookieValue(key, value); } catch { /* cookies disabled */ }
  },
  removeItem(key: string) {
    if (!hasDom()) return;
    try { local()?.removeItem(key); } catch { /* blocked */ }
    try { removeCookieValue(key); } catch { /* cookies disabled */ }
  },
};
