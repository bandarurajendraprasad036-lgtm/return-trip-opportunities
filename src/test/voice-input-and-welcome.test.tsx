import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { VoiceInputButton, cleanSpokenPlace, speechLanguages } from '@/components/VoiceInputButton';
import { WELCOME_MESSAGE } from '../../api/send-whatsapp';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() } }));

type Fake = { lang: string; onresult: ((e: unknown) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const started: Fake[] = [];

class FakeRecognition implements Fake {
  lang = ''; interimResults = false; continuous = false; maxAlternatives = 1;
  onresult: Fake['onresult'] = null; onerror: Fake['onerror'] = null; onend: Fake['onend'] = null;
  start() { started.push(this); }
  stop() { this.onend?.(); }
  abort() { this.onend?.(); }
}

afterEach(() => { cleanup(); started.length = 0; vi.unstubAllGlobals(); });

describe('From / To mic', () => {
  it('listens in Telugu first, then English', () => {
    expect(speechLanguages('te')).toEqual(['te-IN', 'en-IN']);
    expect(speechLanguages('en')).toEqual(['en-IN', 'te-IN']);
    expect(cleanSpokenPlace(' Karimnagar. ')).toBe('Karimnagar');
  });

  it('types the spoken Telugu place name into the box', () => {
    vi.stubGlobal('webkitSpeechRecognition', FakeRecognition);
    const onText = vi.fn();
    render(<VoiceInputButton label="నుండి · From" onText={onText} />);
    fireEvent.click(screen.getByRole('button'));
    expect(started[0]?.lang).toBe('te-IN');
    started[0]!.onresult?.({ results: [{ isFinal: true, 0: { transcript: 'కరీంనగర్.' } }] });
    started[0]!.onend?.();
    expect(onText).toHaveBeenLastCalledWith('కరీంనగర్');
    expect(started).toHaveLength(1);
  });

  it('retries in English when Telugu heard nothing', () => {
    vi.stubGlobal('webkitSpeechRecognition', FakeRecognition);
    const onText = vi.fn();
    render(<VoiceInputButton label="వరకు · To" onText={onText} />);
    fireEvent.click(screen.getByRole('button'));
    started[0]!.onerror?.({ error: 'no-speech' });
    started[0]!.onend?.();
    expect(started[1]?.lang).toBe('en-IN');
    started[1]!.onresult?.({ results: [{ isFinal: true, 0: { transcript: 'Hyderabad' } }] });
    started[1]!.onend?.();
    expect(onText).toHaveBeenLastCalledWith('Hyderabad');
  });

  it('does not retry when the microphone is blocked', () => {
    vi.stubGlobal('webkitSpeechRecognition', FakeRecognition);
    render(<VoiceInputButton label="నుండి · From" onText={vi.fn()} />);
    fireEvent.click(screen.getByRole('button'));
    act(() => { started[0]!.onerror?.({ error: 'not-allowed' }); started[0]!.onend?.(); });
    expect(started).toHaveLength(1);
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('false');
  });

  it('stays visible and explains when the browser cannot listen', () => {
    render(<VoiceInputButton label="నుండి · From" onText={vi.fn()} />);
    expect(screen.getByRole('button')).toBeTruthy();
  });
});

describe('WhatsApp A-to-Z welcome guide', () => {
  it('has the download, registration and bell steps in Telugu with the link', () => {
    expect(WELCOME_MESSAGE).toContain('https://gayatrione.com');
    expect(WELCOME_MESSAGE).toContain('డౌన్‌లోడ్ (Download)');
    expect(WELCOME_MESSAGE).toContain('Add to Home Screen / Install App');
    expect(WELCOME_MESSAGE).toContain('OTP');
    expect(WELCOME_MESSAGE).toContain('పేరు, ఊరు, వృత్తి');
    expect(WELCOME_MESSAGE).toContain('"Allow"');
    expect(WELCOME_MESSAGE).not.toMatch(/7032436036|rajendra/i);
  });
});
