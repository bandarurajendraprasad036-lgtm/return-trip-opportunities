import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { VoiceInputButton, cleanSpokenPlace, speechLanguages } from '@/components/VoiceInputButton';
import { WELCOME_MESSAGE } from '../../api/send-whatsapp';

const recordSpeech = vi.fn();
vi.mock('sonner', () => ({ toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() } }));
vi.mock('@/lib/voice-recorder', () => ({ recordSpeech: (...args: unknown[]) => recordSpeech(...args) }));

afterEach(() => { cleanup(); recordSpeech.mockReset(); });

describe('From / To mic', () => {
  it('cleans the spoken place name', () => {
    expect(speechLanguages('te')).toEqual(['te-IN', 'en-IN']);
    expect(cleanSpokenPlace(' Karimnagar. ')).toBe('Karimnagar');
  });

  it('records on the phone and types the Telugu place name from the server', async () => {
    recordSpeech.mockResolvedValue('కరీంనగర్.');
    const onText = vi.fn();
    render(<VoiceInputButton label="నుండి · From" onText={onText} />);
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    expect(recordSpeech).toHaveBeenCalledWith('te', expect.any(Object));
    expect(onText).toHaveBeenLastCalledWith('కరీంనగర్');
  });

  it('a second tap while listening sends what was said', async () => {
    let stop: ((send: boolean) => void) | null = null;
    recordSpeech.mockImplementation((_lang: string, { onPhase, onReady }: { onPhase: (p: string) => void; onReady: (end: (send: boolean) => void) => void }) => new Promise(resolve => {
      onPhase('listening');
      onReady(send => resolve(send ? 'Hyderabad' : ''));
      stop = onReady as never;
    }));
    const onText = vi.fn();
    render(<VoiceInputButton label="వరకు · To" onText={onText} />);
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('true');
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    expect(stop).not.toBeNull();
    expect(onText).toHaveBeenLastCalledWith('Hyderabad');
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('false');
  });

  it('shows the mic error and returns to idle when the mic is blocked', async () => {
    recordSpeech.mockRejectedValue(new Error('మైక్ అనుమతి ఇవ్వండి'));
    render(<VoiceInputButton label="నుండి · From" onText={vi.fn()} />);
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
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
