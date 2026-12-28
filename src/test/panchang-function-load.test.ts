import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { panchangFor } from '../../api/_panchang';

describe('WhatsApp webhook can load the panchang module on Vercel', () => {
  it('loads astronomy-engine through its CommonJS build, never the ESM file Vercel cannot run', () => {
    const panchang = readFileSync('api/_panchang.ts', 'utf8');
    expect(panchang).toContain("from './_astronomy.js'");
    expect(panchang).not.toContain("from 'astronomy-engine'");
    expect(readFileSync('api/_astronomy.ts', 'utf8')).toContain("createRequire(import.meta.url)('astronomy-engine')");
  });

  it('gives the website the ES module, since browsers have no require', () => {
    expect(readFileSync('src/lib/astronomy-esm.ts', 'utf8')).toContain("import * as Astronomy from 'astronomy-engine'");
    expect(readFileSync('vite.config.ts', 'utf8')).toContain('/src/lib/astronomy-esm.ts');
  });

  it('still computes tithi and nakshatra', () => {
    const today = panchangFor('2026-12-28');
    expect(today.tithi.name.length).toBeGreaterThan(0);
    expect(today.nakshatra.name.length).toBeGreaterThan(0);
  });
});
