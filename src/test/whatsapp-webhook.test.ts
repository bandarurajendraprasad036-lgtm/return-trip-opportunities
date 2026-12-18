import { afterEach, describe, expect, it, vi } from 'vitest';
import { WHERE_REPLY, classify, cleanAnswer, withSiteLink } from '../../api/whatsapp-webhook';
import { sendAllRotating, sendWithFailover } from '../../api/_whatsapp-config';
import { onboardingMessage, registerHelpText } from '../../api/_onboarding';

describe('WhatsApp auto-reply rules', () => {
  it('answers greetings and first messages with the welcome menu', () => {
    for (const text of ['Hi', 'hello!', 'హాయ్', 'Hello sir I need a plumber']) expect(classify(text, false)).toBe('hi');
    expect(classify('evening lorry available?', true)).toBe('hi');
    expect(classify('evening lorry available?', false)).toBe('none');
  });

  it('maps 1 / 2 / 3, OK and NO / STOP', () => {
    expect(classify(' 2 ', false)).toBe('menu_2');
    expect(classify('3)', true)).toBe('menu_3');
    expect(classify('Ok 👍', false)).toBe('ok');
    expect(classify('STOP', true)).toBe('opt_out');
    expect(classify('no.', false)).toBe('opt_out');
  });

  it('answers registration / link / download questions and "which town?"', () => {
    for (const text of ['నేను ఎలా రిజిస్ట్రేషన్ చేసుకోవాలి గాయత్రి వన్', 'రిజిస్ట్రేషన్', 'గాయత్రి వన్ లింక్', 'డౌన్లోడ్', 'డౌన్‌లోడ్', 'Register', 'Join cheyali', 'ఎలా?'])
      expect(classify(text, false)).toBe('register');
    for (const text of ['మీది ఏ ఊరు', 'మీరు ఎక్కడ ఉంటారు?', 'where are you from']) expect(classify(text, false)).toBe('where');
    // Existing replies keep priority.
    expect(classify('8', false)).toBe('menu_8');
    expect(classify('పోస్ట్ ఎలా పెట్టాలి?', false)).toBe('dont_know');
    expect(classify('కరీంనగర్', false)).toBe('none');
  });

  it('puts the site link in every reply', () => {
    expect(withSiteLink('ధన్యవాదాలు')).toContain('https://gayatrione.com');
    expect(withSiteLink('see https://www.gayatrione.com/?setup=9876543210')).toBe('see https://www.gayatrione.com/?setup=9876543210');
    expect(WHERE_REPLY).toContain('మంచిర్యాల (తెలంగాణ)');
    expect(registerHelpText('9876543210')).toContain('/?setup=9876543210');
  });
});

describe('WhatsApp registration answers and morning messages', () => {
  it('accepts real town / work names only', () => {
    expect(cleanAnswer('  కాకినాడ  ')).toBe('కాకినాడ');
    expect(cleanAnswer('Ram Nagar')).toBe('Ram Nagar');
    for (const bad of ['a', '12345', 'https://spam.example', 'x'.repeat(61)]) expect(cleanAnswer(bad)).toBeNull();
  });

  it('builds the day-5 request with the subscribe link and the business offer', () => {
    const whatsapp = onboardingMessage('day5', '9123456789', true, true);
    expect(whatsapp).toContain('https://www.gayatrione.com/subscribe?phone=9123456789');
    expect(whatsapp).toContain('రిటర్న్ ట్రిప్స్');
    expect(whatsapp).toContain('NO అని రిప్లై');
    const app = onboardingMessage('day5', '9123456789', false, false);
    expect(app).not.toContain('రిటర్న్ ట్రిప్స్');
    expect(app).not.toContain('NO అని రిప్లై');
    expect(onboardingMessage('day1', '9123456789', false, true)).toContain('https://www.gayatrione.com/?setup=9123456789');
  });
});

describe('multi-SIM failover', () => {
  afterEach(() => vi.unstubAllGlobals());

  const stubProvider = (status: Record<string, number>) => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      const key = String((init.headers as Record<string, string>)['Authorization']).replace('Bearer ', '');
      calls.push(key);
      return new Response('{}', { status: status[key] ?? 200 });
    }));
    return calls;
  };

  it('moves to the next SIM when the main SIM is blocked, and skips it for the rest of the run', async () => {
    const calls = stubProvider({ 'main-sim-key-1': 403 });
    const dead = new Set<string>();
    const keys = ['main-sim-key-1', 'bulk-sim-key-2', 'bulk-sim-key-3'];
    expect((await sendWithFailover(keys, '9123456701', 'hi', dead)).ok).toBe(true);
    expect((await sendWithFailover(keys, '9123456702', 'hi', dead)).ok).toBe(true);
    expect(calls).toEqual(['main-sim-key-1', 'bulk-sim-key-2', 'bulk-sim-key-2']);
  });

  it('does not try every SIM for a number WhatsApp rejects', async () => {
    const calls = stubProvider({ 'main-sim-key-1': 422 });
    expect((await sendWithFailover(['main-sim-key-1', 'bulk-sim-key-2'], '9123456701', 'hi')).ok).toBe(false);
    expect(calls).toEqual(['main-sim-key-1']);
  });
});

describe('bulk SIM rotation', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('spreads messages evenly across every bulk SIM', async () => {
    vi.useFakeTimers();
    const used: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      used.push(String((init.headers as Record<string, string>)['Authorization']));
      return new Response('{}', { status: 200 });
    }));
    const sending = sendAllRotating(['key-aaaaaaaaaa', 'key-bbbbbbbbbb', 'key-cccccccccc'], ['9123456701', '9123456702', '9123456703', '9123456704', '9123456705', '9123456706'], 'hello');
    await vi.runAllTimersAsync();
    const results = await sending;
    vi.useRealTimers();
    expect(results.every(r => r.ok)).toBe(true);
    const counts = used.reduce<Record<string, number>>((all, key) => ({ ...all, [key]: (all[key] ?? 0) + 1 }), {});
    expect(Object.values(counts)).toEqual([2, 2, 2]);
  });
});
