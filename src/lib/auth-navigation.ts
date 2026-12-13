import { safeSession } from '@/lib/safe-storage';
const RETURN_KEY = 'gayatri-auth-return';
const RETURN_PATHS = new Set(['/', '/feed', '/post/new', '/vehicles', '/work', '/services', '/bell-board', '/dashboard', '/my-posts', '/notifications']);

export function safeAuthReturn(value: string | null): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  const parsed = new URL(value, 'https://app.invalid');
  if (parsed.origin !== 'https://app.invalid' || !RETURN_PATHS.has(parsed.pathname)) return null;
  return parsed.pathname + parsed.search + parsed.hash;
}

export function rememberAuthReturn(href: string) {
  const safe = safeAuthReturn(href);
  if (safe) safeSession.setItem(RETURN_KEY, safe);
}

export function takeAuthReturn(fallback: '/' | '/feed' | '/admin-login'): string {
  const saved = safeSession.getItem(RETURN_KEY);
  safeSession.removeItem(RETURN_KEY);
  return fallback === '/admin-login' ? fallback : safeAuthReturn(saved) ?? fallback;
}
