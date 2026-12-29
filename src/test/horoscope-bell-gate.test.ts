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
  it('asks Allow inside the tap, before login, and registers push after login', () => {
    const gate = readFileSync('src/components/horoscope/BellGate.tsx', 'utf8');
    const ring = gate.slice(gate.indexOf('const ring = () => {'));
    expect(ring.indexOf('requestBrowserPermission()')).toBeLessThan(ring.indexOf("setStage('login')"));
    expect(gate).toContain('<LoginChoices purpose="register" onDone={() => void subscribe()} />');
    const subscribe = readFileSync('src/lib/bell-subscribe.ts', 'utf8');
    expect(subscribe).toContain("supabase.rpc('record_my_bell'");
    expect(subscribe).toContain('registerPushDevice(');
    const dialog = readFileSync('src/components/HoroscopeDialog.tsx', 'utf8');
    expect(dialog).toContain('const gate = !bellDone && (meLoading || needsBellGate(!!me));');
  });
  it('the rashi phalalu popup rings the same bell before the WhatsApp buttons', () => {
    const rashi = readFileSync('src/components/RashiSearch.tsx', 'utf8');
    expect(rashi).toContain('const gate = !bellDone && (meLoading || needsBellGate(!!me));');
    expect(rashi).toContain('<BellGate what="రాశి ఫలాలు" onDone={() => setBellDone(true)} />');
    expect(rashi.indexOf('{!gate && <>')).toBeLessThan(rashi.indexOf('ownWhatsappLink(text)'));
  });
});
