import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADMIN_WHATSAPP } from '@/components/AboutDialog';

const files = (dir: string): string[] => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? files(path) : /\.(tsx?|html)$/.test(name) ? [path] : [];
});

describe('home tiles and the one visible number', () => {
  it('shows today\'s tithi and the referral dhamaka as small side-by-side boxes that open the full details', () => {
    const tiles = readFileSync('src/components/HomeQuickTiles.tsx', 'utf8');
    expect(tiles).toContain('grid-cols-2');
    expect(tiles).toContain('<PanchangBox />');
    expect(tiles).toContain('<ReferralDhamaka />');
    expect(readFileSync('src/routes/index.tsx', 'utf8')).toContain('<HomeQuickTiles />');
  });

  it('never shows 7032436036 anywhere in the app or site; only 7995799088', () => {
    expect(ADMIN_WHATSAPP).toBe('https://wa.me/917995799088');
    // src/lib/phone.ts holds the admin numbers only as a hide list (isAdminNumber), never to display them.
    const visible = files('src').filter(path => !path.includes(`${join('src', 'test')}`) && !path.endsWith('routeTree.gen.ts') && !path.endsWith(join('src', 'lib', 'phone.ts')));
    const leaks = visible.filter(path => readFileSync(path, 'utf8').includes('7032436036'));
    expect(leaks).toEqual([]);
  });
});
