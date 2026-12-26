import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { indianPhone, isVirtualNumber, lookupKey, originalNumbers, SERPER_FREE_SEARCHES, serperKey, telHref } from '@/lib/india-search';

describe('All-India original number search', () => {
  it('normalises Indian mobiles and landlines', () => {
    expect(indianPhone('+91 98765 43210')).toBe('9876543210');
    expect(indianPhone('098765 43210')).toBe('9876543210');
    expect(indianPhone('07947 123456')).toBe('07947123456');
    expect(indianPhone('08736 252525')).toBe('08736252525');
    expect(indianPhone('+91 40 2345 6789')).toBe('04023456789');
    expect(indianPhone('12345')).toBeNull();
    expect(indianPhone(undefined)).toBeNull();
  });

  it('keeps only owner numbers: no Justdial, IndiaMART, Sulekha, TradeIndia or virtual IVR numbers', () => {
    const kept = originalNumbers([
      { title: 'Sri Sai Plumbing Works', phoneNumber: '+91 98480 12345', address: 'Main Rd, Mancherial', cid: '1' },
      { title: 'Plumbers - Justdial', phoneNumber: '+91 98480 99999', website: 'https://www.justdial.com/Mancherial/Plumbers' },
      { title: 'Pipes Supplier', phoneNumber: '+91 98480 77777', website: 'https://www.indiamart.com/x' },
      { title: 'Sulekha Plumbers', phoneNumber: '+91 98480 66666' },
      { title: 'Trade Pipes', phoneNumber: '+91 98480 55555', website: 'https://tradeindia.com/a' },
      { title: 'Virtual Desk', phoneNumber: '07947 123456' },
      { title: 'Virtual Desk 2', phoneNumber: '+91 80 4512 3456' },
      { title: 'Virtual Desk 3', phoneNumber: '04046 123456' },
      { title: 'No Phone Shop' },
      { title: 'Same Owner Again', phoneNumber: '9848012345' },
    ]);
    expect(kept).toEqual([{ name: 'Sri Sai Plumbing Works', phone: '9848012345', address: 'Main Rd, Mancherial', placeCid: '1' }]);
    expect(isVirtualNumber('08045123456')).toBe(true);
    expect(isVirtualNumber('08736252525')).toBe(false);
  });

  it('reads the Serper key even from a pasted link', () => {
    const key = 'a'.repeat(20) + '0123456789abcdef0123';
    expect(serperKey(` ${key} `)).toBe(key);
    expect(serperKey(`https://google.serper.dev/search?q=x&apiKey=${key}`)).toBe(key);
    expect(serperKey('')).toBeNull();
  });

  it('treats aggregator-only results as not found', () => {
    expect(originalNumbers([{ title: 'Justdial', phoneNumber: '9848011111', website: 'justdial.com' }])).toEqual([]);
  });

  it('calls landlines without +91 and mobiles with it', () => {
    expect(telHref('9876543210')).toBe('tel:+919876543210');
    expect(telHref('08736252525')).toBe('tel:08736252525');
    expect(lookupKey(' Plumber ', 'Mancherial')).toBe('plumber|mancherial');
  });

  it('uses Supabase first, Serper places second, then the 100-member town alert', () => {
    expect(SERPER_FREE_SEARCHES).toBe(2500);
    const server = readFileSync('src/lib/india-search.server.ts', 'utf8');
    expect(server).toContain('https://google.serper.dev/places');
    expect(server).toContain("process.env['SERPER_API_KEY']");
    expect(server).toContain("from('india_numbers').upsert(");
    const assistant = readFileSync('src/lib/family-assistant.functions.ts', 'utf8');
    expect(assistant.indexOf('findServices(categories, towns).then')).toBeLessThan(assistant.indexOf('searchGoogleBusiness('));
    expect(readFileSync('src/components/FamilyAvatarCard.tsx', 'utf8')).toContain("type: 'ask_town'");
  });
});

describe('two-way voice turn', () => {
  it('records with MediaRecorder: ends after 3 s with no speech, 1.5 s of silence or a second tap, then /api/transcribe', () => {
    const recorder = readFileSync('src/lib/voice-recorder.ts', 'utf8');
    expect(recorder).toContain('export const SILENCE_MS = 1500');
    expect(recorder).toContain('export const NO_SPEECH_MS = 3000');
    expect(recorder).toContain("fetch('/api/transcribe'");
    const hook = readFileSync('src/lib/use-family-voice.ts', 'utf8');
    for (const source of [recorder, hook, readFileSync('src/components/VoiceInputButton.tsx', 'utf8')]) {
      expect(source).not.toMatch(/\.(webkit)?SpeechRecognition\b|webkitSpeechRecognition\?|speechRecognitionClass\(/);
    }
    expect(hook).toContain("fetch('/api/tts'");
    const card = readFileSync('src/components/FamilyAvatarCard.tsx', 'utf8');
    expect(card).toContain("if (voice.state === 'listening') { voice.stopListening(); return; }");
    // A mic that will not open never shows a warning: the typing box (keyboard mic) takes over.
    expect(card).not.toContain('MIC_DENIED');
    expect(card).toContain('typeBox.current?.focus()');
    expect(card).not.toContain('మైక్ ఇంకా బ్లాక్‌లో ఉంది');
    expect(card).toContain('setTimeout(() => { if (handsFree.current && !busy.current) void talk(true); }, REOPEN_MIC_MS)');
  });

  it('keeps the assistant box always open on the home (it never disappears)', () => {
    const ask = readFileSync('src/components/HomeAsk.tsx', 'utf8');
    expect(ask).toContain('<FamilyAvatarCard start={start} />');
    expect(ask).not.toContain('onClose');
  });
});
