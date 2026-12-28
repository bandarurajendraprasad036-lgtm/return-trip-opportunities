import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { panchangFor } from '../../api/_panchang';

describe('WhatsApp webhook can load the panchang module on Vercel', () => {
  it('loads astronomy-engine through its CommonJS build, never the ESM file Vercel cannot run', () => {
    const source = readFileSync('api/_panchang.ts', 'utf8');
    expect(source).toContain("createRequire(import.meta.url)('astronomy-engine')");
    expect(source).not.toMatch(/^import\s+(\*\s+as\s+\w+|\w+|\{[^}]*\})\s+from\s+'astronomy-engine'/m);
  });

  it('still computes tithi and nakshatra', () => {
    const today = panchangFor('2026-12-28');
    expect(today.tithi.name.length).toBeGreaterThan(0);
    expect(today.nakshatra.name.length).toBeGreaterThan(0);
  });
});
