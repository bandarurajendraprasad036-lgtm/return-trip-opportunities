import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Supabase keep-alive', () => {
  it('/api/keep-alive reads one profile id and answers active with a timestamp, never cached', () => {
    const fn = readFileSync('api/keep-alive.ts', 'utf8');
    expect(fn).toContain(".from('profiles').select('id').limit(1)");
    expect(fn).toContain("{ code: 200, body: { status: 'active', timestamp } }");
    expect(fn).toContain("res.setHeader('Cache-Control', 'no-store')");
    const route = readFileSync('src/routes/api/keep-alive.ts', 'utf8');
    expect(route).toContain("createFileRoute('/api/keep-alive')");
  });

  it('the home page pings at most once a day, after load, in the background', () => {
    const home = readFileSync('src/routes/index.tsx', 'utf8');
    expect(home).toContain('useEffect(() => scheduleKeepAlive(), []);');
    const ping = readFileSync('src/lib/keep-alive.ts', 'utf8');
    expect(ping).toContain("fetch('/api/keep-alive'");
    expect(ping).toContain("localStorage.getItem(LAST_PING_KEY) === today()");
    expect(ping).toContain("window.addEventListener('load', whenIdle, { once: true })");
    expect(ping).toContain("body?.status === 'active'");
  });
});
