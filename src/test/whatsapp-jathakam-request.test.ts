import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { answerPlainJathakamRequest, parseReportRequest } from '../../api/_horoscope';
import { EMPTY_PROFILE, jathakamRequestUrl } from '@/lib/horoscope-profile';

/** horoscope_requests returns `latest`; app_settings (prices) returns nothing. */
function fakeDb(latest: Record<string, unknown> | null) {
  const query: Record<string, unknown> = {};
  for (const name of ['select', 'eq', 'not', 'gt', 'order', 'limit', 'in']) query[name] = () => query;
  query['maybeSingle'] = async () => ({ data: latest, error: null });
  const settings: Record<string, unknown> = {};
  for (const name of ['select', 'eq', 'in']) settings[name] = () => settings;
  settings['maybeSingle'] = async () => ({ data: null, error: null });
  return { from: (table: string) => (table === 'horoscope_requests' ? query : settings) } as never;
}

describe('"నా జాతకం పంపండి" on WhatsApp', () => {
  it('the site button types the request and the details the webhook turns into the free 2027 report', () => {
    const url = jathakamRequestUrl({ ...EMPTY_PROFILE, name: 'Ravi', dob: '1990-05-12', phone: '9876543210' });
    expect(url.startsWith('https://wa.me/917995799088?text=')).toBe(true);
    const text = decodeURIComponent(url.split('?text=')[1]!);
    expect(text.startsWith('నా జాతకం పంపండి\n')).toBe(true);
    expect(parseReportRequest(text)).toMatchObject({ name: 'Ravi', birthDate: '1990-05-12' });
  });

  it('other messages are left to the menu', async () => {
    const reply = vi.fn(async () => undefined);
    expect(await answerPlainJathakamRequest(fakeDb(null), '9876543210', 'Hi', 'ASK', reply)).toBe(false);
    expect(reply).not.toHaveBeenCalled();
  });

  it('with no report yet, the details to send are asked', async () => {
    const reply = vi.fn(async () => undefined);
    expect(await answerPlainJathakamRequest(fakeDb(null), '9876543210', 'నా జాతకం పంపండి', 'ASK', reply)).toBe(true);
    expect(reply).toHaveBeenCalledWith('ASK');
  });

  it('their latest report goes back into the chat', async () => {
    const reply = vi.fn(async (_text: string) => undefined);
    const latest = { id: 'r1', full_name: 'Ravi', report: '• 2027 బాగుంటుంది', remedies_status: 'offered', remedies: null };
    expect(await answerPlainJathakamRequest(fakeDb(latest), '9876543210', 'నా జాతకం పంపండి', 'ASK', reply)).toBe(true);
    expect(reply.mock.calls.map(([text]) => text).join('\n')).toContain('• 2027 బాగుంటుంది');
  });

  it('the webhook keeps the sender name with the number and answers plain requests after the report flows', () => {
    const hook = readFileSync('api/whatsapp-webhook.ts', 'utf8');
    expect(hook).toContain('sender_name: senderName');
    expect(hook.indexOf('handleHoroscopeChat(db')).toBeLessThan(hook.indexOf('answerPlainJathakamRequest(db'));
    expect(readFileSync('drizzle/migrations/0247_simple_profile_whatsapp_sender_name.sql', 'utf8'))
      .toContain('ALTER TABLE public.whatsapp_inbound ADD COLUMN IF NOT EXISTS sender_name text');
  });
});
