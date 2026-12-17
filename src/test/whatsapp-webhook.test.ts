import { afterEach, describe, expect, it, vi } from 'vitest';
import { classify } from '../../api/whatsapp-webhook';
import { sendAllRotating } from '../../api/_whatsapp-config';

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
