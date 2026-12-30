import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { FREE_SERVICES_MESSAGE, JATHAKAM_OFFER, RASHI_SHARE_LINE, handleRashiRequest, panchangamLine, rashiForecastMessage } from '../../api/_rashi';
import { indianMobile, typedMobile, whatsappChatLink } from '@/lib/horoscope-offer';
import { normalizeMobile } from '@/lib/phone-dedupe';
import { cleanMobile } from '@/lib/viral-referral';
import { toIndianMobile } from '../../api/send-whatsapp';
import { GAYATRI_PROMO, gayatriWhatsappLink, jathakamShareText, ownWhatsappLink, withPromo } from '../../api/_rashi-names';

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

describe('Mobile numbers in any form', () => {
  const forms = ['9876543210', '09876543210', '+919876543210', '919876543210', '+91 98765 43210', '0 98765-43210', '00919876543210', '+91 0 9876543210'];
  it.each(forms)('%s → 9876543210 everywhere', form => {
    expect(typedMobile(form)).toBe('9876543210');
    expect(indianMobile(form)).toBe('9876543210');
    expect(normalizeMobile(form)).toBe('9876543210');
    expect(cleanMobile(form)).toBe('9876543210');
    expect(toIndianMobile(form)).toBe('9876543210');
  });
  it('a real number that starts with 91 is kept; partial typing is not cut', () => {
    expect(indianMobile('9198765432')).toBe('9198765432');
    expect(typedMobile('+91 98')).toBe('9198');
    expect(typedMobile('0987')).toBe('0987');
    expect(indianMobile('12345')).toBeNull();
  });
  it('opens that number\'s WhatsApp chat as wa.me/91 + 10 digits', () => {
    expect(whatsappChatLink('7036036036', 'hi')).toBe('https://wa.me/917036036036?text=hi');
  });
});

describe('Rashi phalalu message', () => {
  it('has the exact panchangam numbers for every rashi', () => {
    expect(panchangamLine(0)).toBe('💰 ఆదాయం - 5, వ్యయం - 5 | 👑 రాజపూజ్యం - 3, అవమానం - 1');
    expect(panchangamLine(4)).toBe('💰 ఆదాయం - 14, వ్యయం - 2 | 👑 రాజపూజ్యం - 1, అవమానం - 7');
    expect(panchangamLine(8)).toBe('💰 ఆదాయం - 8, వ్యయం - 11 | 👑 రాజపూజ్యం - 6, అవమానం - 3');
    expect(panchangamLine(11)).toBe('💰 ఆదాయం - 8, వ్యయం - 11 | 👑 రాజపూజ్యం - 1, అవమానం - 2');
  });
  it('carries samvatsara, numbers, forecast and ends with the family line (no ₹30 offer)', () => {
    const text = rashiForecastMessage(8, '• బాగుంటుంది');
    expect(text).toContain('శ్రీ పరాభవ నామ సంవత్సరం');
    expect(text).toContain(panchangamLine(8));
    expect(text).toContain(RASHI_SHARE_LINE);
    expect(text.endsWith(RASHI_SHARE_LINE)).toBe(true);
    expect(text).not.toContain('₹30');
    expect(text).not.toContain(JATHAKAM_OFFER);
    // The ₹30 offer stays only in the jathakam messages.
    expect(JATHAKAM_OFFER).toContain('కేవలం ₹30 చెల్లించి');
    expect(JATHAKAM_OFFER.endsWith('https://gayatrione.com')).toBe(true);
  });
  it('the WhatsApp reply works back to back, then the free services follow', async () => {
    const { db } = fakeDb();
    const reply = vi.fn(async (_text: string) => {});
    for (let i = 0; i < 5; i++) expect(await handleRashiRequest(db, '9876543210', 'ధనస్సు రాశి', reply)).toBe(true);
    const texts = reply.mock.calls.map(([text]) => text);
    expect(texts.filter(text => text === FREE_SERVICES_MESSAGE)).toHaveLength(5);
  });
});

describe('Rashi popup', () => {
  const dialog = readFileSync('src/components/RashiSearch.tsx', 'utf8');
  const fn = readFileSync('src/lib/rashi-forecast.functions.ts', 'utf8');
  it('never calls Authkey and never locks', () => {
    expect(fn).not.toMatch(/sendRashiForecast|sendNotice|_whatsapp-config/);
    expect(dialog).not.toMatch(/sendRashiForecast|disabled=|Could not send/);
    // The phalalu are shown on screen; only "for someone else" opens the visitor's own WhatsApp.
    // Not displayed on the site: the full text (promo on top, phalalu below) goes to the visitor's own WhatsApp.
    expect(dialog).not.toContain('<article');
    expect(dialog).toContain('href={ownWhatsappLink(text)}');
    expect(dialog).not.toContain('gayatriWhatsappLink');
    expect(dialog).toContain('whatsappChatLink(mobile, text)');
    expect(dialog).not.toContain('variant="destructive"');
    expect(fn).toContain('withPromo(rashiForecastMessage(');
  });
  it('the jathakam is shown on screen with no WhatsApp button, and the site never sends an Authkey notice', () => {
    const horoscope = readFileSync('src/components/HoroscopeDialog.tsx', 'utf8');
    expect(horoscope).not.toMatch(/ownWhatsappLink|jathakamRequestUrl|wa\.me/);
    expect(horoscope).toContain('<HoroscopeReportView view={view} onChange={setView} />');
    expect(horoscope).toContain('<MembershipCard defaultPhone={profile.phone} startJoin />');
    expect(readFileSync('src/lib/horoscope.functions.ts', 'utf8')).not.toMatch(/sendNotice|_whatsapp-config/);
    expect(gayatriWhatsappLink('Hi')).toBe('https://wa.me/917995799088?text=Hi');
  });
  it('shared text is the services first, then the line, then the forecast or jathakam', () => {
    const text = withPromo('🔔 ధనస్సు రాశి 2027');
    expect(text.startsWith('🚗💥 Up to 70% డిస్కౌంట్‌తో గూడ్స్ రిటర్న్ వెహికల్స్ — \n')).toBe(true);
    expect(text).toContain("గంట క్రింద ఉన్న 'మా సంస్థతో చాట్ చేయండి' ఆప్షన్ టచ్ చేస్తే మొత్తం అర్థమవుతుంది.\n\n-----------------------------------\n🔔 ధనస్సు రాశి 2027");
    expect(text).toContain('🌐 పూర్తి వివరాల కోసం ఇక్కడ క్లిక్ చేయండి: https://gayatrione.com');
    expect(text).not.toContain('7995799088');
    expect(jathakamShareText('Ravi', '• బాగుంటుంది')).toContain('-----------------------------------\n🔔 Ravi గారి 2027 AI జాతకం\n\n• బాగుంటుంది');
    expect(ownWhatsappLink('hi')).toBe('https://wa.me/?text=hi');
    expect(GAYATRI_PROMO).toContain('₹6,000 విలువచేసే 3 జాబ్ యాడ్స్ ఉచితం');
  });
  it('the free jathakam messages end with the ₹30 offer', () => {
    expect(readFileSync('api/_horoscope.ts', 'utf8')).toContain('questionsOffer(prices.questions), JATHAKAM_OFFER]');
  });
});
