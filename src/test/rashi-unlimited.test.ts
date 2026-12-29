import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { FREE_SERVICES_MESSAGE, RASHI_SHARE_LINE, handleRashiRequest, rashiForecastMessage } from '../../api/_rashi';

/** A Supabase stand-in whose saved forecast is always there and whose log insert always works. */
function fakeDb() {
  const inserts: unknown[] = [];
  const query = {
    select: () => query, eq: () => query,
    maybeSingle: async () => ({ data: { forecast: '• 2027 బాగుంటుంది.\n• ఆదాయం పెరుగుతుంది, వ్యయం అదుపులో.' }, error: null }),
    insert: (row: unknown) => { inserts.push(row); return Promise.resolve({ error: null }); },
  };
  return { db: { from: () => query } as never, inserts };
}

describe('Unlimited rashi phalalu', () => {
  it('the same number gets the full forecast and the free services every time, back to back', async () => {
    const { db, inserts } = fakeDb();
    const reply = vi.fn(async (_text: string) => {});
    for (let i = 0; i < 8; i++) expect(await handleRashiRequest(db, '9876543210', 'ధనస్సు రాశి', reply)).toBe(true);
    const texts = reply.mock.calls.map(([text]) => text);
    expect(texts.filter(text => text.includes('ధనస్సు రాశి 2027 రాశి ఫలాలు'))).toHaveLength(8);
    expect(texts.filter(text => text === FREE_SERVICES_MESSAGE)).toHaveLength(8);
    expect(texts.some(text => text.includes('పూర్తయ్యాయి'))).toBe(false);
    expect(inserts).toHaveLength(8);
  });

  it('the forecast ends with the family & friends line and the free services list follows', () => {
    expect(rashiForecastMessage(8, 'x').endsWith(RASHI_SHARE_LINE)).toBe(true);
    expect(RASHI_SHARE_LINE).toContain('మీ కుటుంబ సభ్యులు & మిత్రుల 2027 రాశి ఫలాల కోసం ఇక్కడ క్లిక్ చేయండి: https://gayatrione.com');
    for (const service of ['AI పూర్తి 2027 జాతకం', 'పెళ్లి బయోడేటా', 'జాబ్ బయోడేటా', '100% ఫ్రీ జాబ్స్', 'వెహికల్ బుకింగ్']) expect(FREE_SERVICES_MESSAGE).toContain(service);
  });

  it('no daily, hourly or one-time cap remains on the WhatsApp reply, the site send or the send button', () => {
    const webhook = readFileSync('api/_rashi.ts', 'utf8');
    const site = readFileSync('src/lib/rashi-forecast.functions.ts', 'utf8');
    const dialog = readFileSync('src/components/RashiSearch.tsx', 'utf8');
    for (const source of [webhook, site]) {
      expect(source).not.toMatch(/PER_PHONE_PER_DAY|SITE_PER_HOUR|rashiSendsToday/);
    }
    expect(site).toContain("from('whatsapp_opt_outs')");
    expect(dialog).not.toContain('disabled={busy}');
    expect(dialog).toContain('మరో నంబర్‌కు పంపండి');
    expect(dialog).toContain('WhatsApp లో షేర్ చేయండి');
  });
});
