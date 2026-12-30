import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { needsBellGate } from '@/components/horoscope/BellGate';

const withPermission = (permission: NotificationPermission) => vi.stubGlobal('Notification', { permission });

describe('Jathakam bell gate', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('guests always ring the bell first', () => {
    withPermission('granted');
    expect(needsBellGate(false)).toBe(true);
  });
  it('signed-in visitors ring it until Chrome has been asked', () => {
    withPermission('default');
    expect(needsBellGate(true)).toBe(true);
    withPermission('granted');
    expect(needsBellGate(true)).toBe(false);
    withPermission('denied');
    expect(needsBellGate(true)).toBe(false);
  });
  it('full jathakam needs the 3-step profile ("మీ వివరాలు పూర్తిగా నింపండి" opens the details page)', () => {
    const dialog = readFileSync('src/components/HoroscopeDialog.tsx', 'utf8');
    expect(dialog).toContain('<ProfileRequired what="పూర్తి జాతకం" onNavigate={() => onOpenChange(false)}>');
    expect(dialog).not.toContain('BellGate');
    const notice = readFileSync('src/components/ProfileRequiredNotice.tsx', 'utf8');
    expect(notice).toContain("export const FILL_DETAILS_TITLE = 'మీ వివరాలు పూర్తిగా నింపండి';");
    expect(notice).toContain('<Link to="/my-details" hash="account-profile"');
  });
  it('2027 rashi phalalu stay fully open: no profile, bell or login', () => {
    const rashi = readFileSync('src/components/RashiSearch.tsx', 'utf8');
    expect(rashi).not.toMatch(/BellGate|useMe|ProfileRequired/);
    const gate = readFileSync('src/components/TopProfileBox.tsx', 'utf8');
    expect(gate).toContain("const PROFILE_REQUIRED_PATHS = ['/services', '/categories', '/work', '/vehicles', '/vehicle-demands', '/post/new', '/biodata', '/ai-match', '/track'];");
  });
});
