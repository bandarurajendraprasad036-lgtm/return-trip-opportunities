import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { VoiceInputButton, cleanSpokenPlace, speechLanguages } from '@/components/VoiceInputButton';
import { MIC_DENIED } from '@/lib/voice-recorder';
import { WELCOME_MESSAGE } from '../../api/send-whatsapp';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() } }));

const recorders: FakeRecorder[] = [];
class FakeRecorder {
  static isTypeSupported = (type: string) => type === 'audio/webm';
  state = 'inactive'; mimeType = 'audio/webm';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() { recorders.push(this); }
  start() { this.state = 'recording'; }
  stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob(['voice'], { type: 'audio/webm' }) }); this.onstop?.(); }
}

function phoneMic({ getUserMedia, permission = 'granted', text = 'కరీంనగర్.' }: { getUserMedia?: () => Promise<unknown>; permission?: string; text?: string } = {}) {
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn(getUserMedia ?? (async () => ({ getTracks: () => [{ stop() {} }] }))) } });
  Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query: vi.fn(async () => ({ state: permission })) } });
  const fetchMock = vi.fn(async () => Response.json({ text }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup(); recorders.length = 0; vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.mocked(toast.error).mockClear();
  Reflect.deleteProperty(navigator, 'mediaDevices'); Reflect.deleteProperty(navigator, 'permissions');
});

describe('From / To mic', () => {
  it('listens in Telugu first, then English', () => {
    expect(speechLanguages('te')).toEqual(['te-IN', 'en-IN']);
    expect(speechLanguages('en')).toEqual(['en-IN', 'te-IN']);
    expect(cleanSpokenPlace(' Karimnagar. ')).toBe('Karimnagar');
  });

  it('records with MediaRecorder (no SpeechRecognition), sends it to /api/transcribe and types the place name', async () => {
    const fetchMock = phoneMic();
    const onText = vi.fn();
    render(<VoiceInputButton label="నుండి · From" onText={onText} />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(recorders[0]?.state).toBe('recording'));
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2000);
    // Second tap stops the recording and sends it.
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(onText).toHaveBeenLastCalledWith('కరీంనగర్'));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/transcribe');
    expect((init.body as FormData).get('lang')).toBe('te');
    expect((init.body as FormData).get('audio')).toBeInstanceOf(Blob);
  });

  it('shows the "mic blocked" warning only when the permission is really denied', async () => {
    const fetchMock = phoneMic({ permission: 'denied', getUserMedia: async () => { throw new DOMException('no', 'NotAllowedError'); } });
    render(<VoiceInputButton label="నుండి · From" onText={vi.fn()} />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(MIC_DENIED));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('false');
  });

  it('a dismissed permission prompt is not reported as blocked', async () => {
    phoneMic({ permission: 'prompt', getUserMedia: async () => { throw new DOMException('no', 'NotAllowedError'); } });
    render(<VoiceInputButton label="నుండి · From" onText={vi.fn()} />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error).not.toHaveBeenCalledWith(MIC_DENIED);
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
