import { beforeEach, describe, expect, it } from 'vitest';
import { grahaSigns, istClock, panchangFor, panchangNotice } from '@/lib/panchang';
import { chartFacts, ganaOf, horoscopeInstructions, nadiOf, parseReportRequest, remediesInstructions, remediesOffer, splitInfluence, whatsappChunks } from '../../api/_horoscope';
import { classify, isHoroscopeQuestion } from '../../api/whatsapp-webhook';
import { panchangWindowOpen } from '@/lib/panchang-notices.server';
import { isFreeCode } from '@/lib/horoscope-code.server';
import { PRICE_PRESETS, QUESTIONS_PER_PACK, indianMobile, parseOffer, reportPrice } from '@/lib/horoscope-offer';
import { questionInstructions, questionsOffer, reportLink, whatsappReport } from '../../api/_horoscope';
import { horoscopeWhatsappText, horoscopeWhatsappUrl } from '@/lib/horoscope-profile';
import {
  BIODATA_STORAGE_KEY, CUSTOM_KEY, HIDDEN_KEY, customFields, displayValue, filledCustom, hasDetails, loadBiodata, saveBiodata, serializeCustom, visibleValue, withHidden,
} from '@/lib/biodata';

describe('panchang', () => {
  it('matches the published panchang for Diwali 2024 (Amavasya till ~6:16 PM, Swati till ~3:31 AM)', () => {
    const p = panchangFor('2024-11-01');
    expect(p.tithi.name).toBe('అమావాస్య');
    expect(p.tithi.paksha).toBe('కృష్ణ పక్షం');
    expect(p.nakshatra.en).toBe('Swati');
    expect(istClock(p.tithi.ends!, p.day)).toMatch(/^6:1[5-8] PM$/);
    expect(istClock(p.nakshatra.ends!, p.day)).toMatch(/^రేపు 3:(29|3[0-3]) AM$/);
  });

  it('builds the 5 AM notice in Telugu with tithi, nakshatra and Moon sign', () => {
    const text = panchangNotice(panchangFor('2024-11-01'));
    expect(text).toContain('అమావాస్య');
    expect(text).toContain('నక్షత్రం: స్వాతి');
    expect(text).toContain('చంద్ర రాశి: తుల');
  });

  it('gives nine grahas with Rahu and Ketu opposite', () => {
    const signs = grahaSigns(new Date('2024-11-01T06:00:00+05:30'));
    expect(signs).toHaveLength(9);
    const rahu = signs.find(s => s.en === 'Rahu')!;
    const ketu = signs.find(s => s.en === 'Ketu')!;
    expect(rahu.rashiEn).toBe('Meena (Pisces)');
    expect(ketu.rashiEn).toBe('Kanya (Virgo)');
  });

  it('sends only between 5:00 and 6:59 IST', () => {
    expect(panchangWindowOpen(new Date('2026-12-28T04:59:00+05:30'))).toBe(false);
    expect(panchangWindowOpen(new Date('2026-12-28T05:00:00+05:30'))).toBe(true);
    expect(panchangWindowOpen(new Date('2026-12-28T06:59:00+05:30'))).toBe(true);
    expect(panchangWindowOpen(new Date('2026-12-28T07:00:00+05:30'))).toBe(false);
  });
});

describe('AI horoscope', () => {
  it('accepts jaivaasavi in any letter case and with spaces, nothing else', () => {
    for (const typed of ['jaivaasavi', 'JAIVAASAVI', 'JaiVaasavi', 'jai vaasavi', ' Jai  Vaasavi ']) expect(isFreeCode(typed)).toBe(true);
    for (const typed of ['GAYATRI1', 'jaivasavi', 'jaivaasavi1', '']) expect(isFreeCode(typed)).toBe(false);
  });

  it('normalises Indian mobiles and rejects others', () => {
    expect(indianMobile('+91 70324 36036')).toBe('7032436036');
    expect(indianMobile('07032436036')).toBe('7032436036');
    expect(indianMobile('5032436036')).toBeNull();
    expect(indianMobile('12345')).toBeNull();
  });

  it('is free by default (Payment Mode OFF), with ₹20 doshas & remedies and ₹20 per 5 questions', () => {
    for (const broken of [null, 'not json']) {
      const offer = parseOffer(broken);
      expect(offer).toMatchObject({ paymentMode: false, report: 30, remedies: 20, questions: 20 });
      expect(reportPrice(offer)).toBe(0);
    }
    const on = parseOffer('{"paymentMode":true,"report":"749","remedies":"50","questions":30}');
    expect(on).toMatchObject({ paymentMode: true, report: 749, remedies: 50, questions: 30 });
    expect(reportPrice(on)).toBe(749);
    // A string "false" must never switch payments on.
    expect(parseOffer('{"paymentMode":"false"}').paymentMode).toBe(false);
    expect(QUESTIONS_PER_PACK).toBe(5);
    expect(PRICE_PRESETS).toEqual([0, 20, 30, 50, 749]);
  });

  it('keeps the free 2027 report free of remedies and question answers', () => {
    const te = horoscopeInstructions('te');
    expect(te).toContain('simple, everyday Telugu');
    expect(te).toContain('2027');
    expect(te).toMatch(/gana and nadi/);
    expect(te).toMatch(/Today's and this week's rashi phalalu/);
    expect(te).toMatch(/single mild graha influence/);
    expect(te).toMatch(/Never give ANY remedy, pooja, temple, mantra, fasting, daana or gemstone advice anywhere/);
    expect(te).toMatch(/Never answer personal questions/);
    expect(te).toMatch(/INFLUENCE:/);
    expect(questionInstructions('te')).toMatch(/paid question/);
    expect(horoscopeInstructions('hi')).toContain('simple, everyday Hindi');
    expect(horoscopeInstructions('xx')).toContain('simple, everyday Telugu');
    const remedies = remediesInstructions('te');
    expect(remedies).toMatch(/Abhishekam/);
    expect(remedies).toMatch(/Navagraha/);
    expect(remedies).toMatch(/Anjaneya/);
    expect(remedies).toMatch(/Never suggest gemstones/);
  });

  it('adds the owner\'s no-pressure offer with the admin price, and keeps the influence line out of the message', () => {
    const offer = remediesOffer(45);
    expect(offer).toContain('ఎలాంటి ఒత్తిడి లేదు');
    expect(offer).toContain('₹45 చెల్లించి పొందవచ్చు');
    expect(offer).toContain('స్క్రీన్‌షాట్‌ను ఇక్కడే ఈ చాట్‌లో పంపండి');
    expect(questionsOffer(25)).toContain('₹25 కు 5 ప్రశ్నలు');
    const chat = whatsappReport('• నమస్కారం', { remedies: 20, questions: 20 });
    expect(chat).toContain('2027 AI జాతకం');
    expect(chat).toContain('₹20 చెల్లించి పొందవచ్చు');
    expect(chat).toContain('₹20 కు 5 ప్రశ్నలు');
    // Once remedies are paid for, the chat copy stops offering them.
    expect(whatsappReport('• నమస్కారం', { remedies: 20, questions: 20 }, true)).not.toContain('₹20 చెల్లించి పొందవచ్చు');
    expect(reportLink('11111111-2222-3333-4444-555555555555', 'a'.repeat(32))).toBe(`https://gayatrione.com/jatakam/11111111-2222-3333-4444-555555555555?k=${'a'.repeat(32)}`);
    expect(splitInfluence('• నమస్కారం\nINFLUENCE: Shani transit in 12th from Moon')).toEqual({ body: '• నమస్కారం', influence: 'Shani transit in 12th from Moon' });
    expect(splitInfluence('just text').influence).toBeNull();
  });

  it('knows each nakshatra\'s gana and nadi', () => {
    expect([ganaOf(0), nadiOf(0)]).toEqual(['Deva', 'Adi']); // Ashwini
    expect([ganaOf(2), nadiOf(2)]).toEqual(['Rakshasa', 'Antya']); // Krittika
    expect([ganaOf(3), nadiOf(3)]).toEqual(['Manushya', 'Antya']); // Rohini
    expect([ganaOf(26), nadiOf(26)]).toEqual(['Deva', 'Antya']); // Revati
    const counts = (pick: (i: number) => string) => Array.from({ length: 27 }, (_, i) => pick(i)).reduce<Record<string, number>>((all, g) => ({ ...all, [g]: (all[g] ?? 0) + 1 }), {});
    expect(counts(ganaOf)).toEqual({ Deva: 9, Manushya: 9, Rakshasa: 9 });
    expect(counts(nadiOf)).toEqual({ Adi: 9, Madhya: 9, Antya: 9 });
  });

  it('reads the details message the site types into WhatsApp', () => {
    const text = horoscopeWhatsappText({ unlocked: true, name: 'రాము', dob: '1990-05-15', time: '06:30', place: 'మంచిర్యాల', rashi: 'మేషం', phone: '7032436036', question: 'పెళ్లి ఎప్పుడు?' });
    expect(text).toBe('Hi, నా AI జాతకం రిపోర్ట్ కావాలి:\n• పేరు: రాము\n• పుట్టిన తేదీ: 15-05-1990\n• పుట్టిన సమయం: 06:30\n• ఊరు / రాశి: మంచిర్యాల / మేషం\n• మొబైల్: 7032436036\n• నా ప్రశ్న: పెళ్లి ఎప్పుడు?');
    expect(parseReportRequest(text)).toEqual({ name: 'రాము', birthDate: '1990-05-15', birthTime: '06:30', place: 'మంచిర్యాల', rashi: 'మేషం', question: 'పెళ్లి ఎప్పుడు?' });
    const bare = horoscopeWhatsappText({ unlocked: true, name: 'సీత', dob: '2001-01-09', time: '', place: '', rashi: '', phone: '9876543210', question: '' });
    expect(bare).not.toContain('నా ప్రశ్న');
    expect(parseReportRequest(bare)).toEqual({ name: 'సీత', birthDate: '2001-01-09', birthTime: null, place: null, rashi: null, question: null });
    expect(parseReportRequest('Hi')).toBeNull();
    expect(parseReportRequest('Hi, నా AI జాతకం రిపోర్ట్ కావాలి:\n• పేరు: x\n• పుట్టిన తేదీ: 99-99-2999')).toBeNull();
  });

  it('opens the right wa.me number with the encoded details', () => {
    const url = horoscopeWhatsappUrl({ unlocked: true, name: 'రాము', dob: '1990-05-15', time: '', place: '', rashi: '', phone: '7032436036', question: '' });
    expect(url.startsWith('https://wa.me/917995799088?text=')).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1]!)).toContain('• పేరు: రాము');
  });

  it('treats ordinary sentences as astrologer questions but keeps menu words for the menu', () => {
    expect(isHoroscopeQuestion(classify('నా పెళ్లి ఎప్పుడు జరుగుతుంది', false))).toBe(true);
    for (const word of ['Hi', 'OK', '1', 'STOP']) expect(isHoroscopeQuestion(classify(word, false))).toBe(false);
  });

  it('gives the AI computed chart facts, preferring the rashi the member gave', () => {
    const facts = chartFacts({ id: 'x', full_name: 'రాము', birth_date: '1990-05-15', birth_time: '06:30', birth_place: 'మంచిర్యాల', rashi: 'మేషం', language: 'te' }, '2024-11-01');
    expect(facts).toContain('Name: రాము');
    expect(facts).toContain('Rashi the member says they have: మేషం');
    expect(facts).toMatch(/Computed Janma Nakshatra: \w+/);
    expect(facts).toContain('Today (2024-11-01): Krishna Paksha Amavasya, nakshatra Swati');
    expect(facts).toMatch(/Gana \(from nakshatra\): (Deva|Manushya|Rakshasa)\. Marriage Gana matching:/);
    expect(facts).toMatch(/Nadi \(from nakshatra\): (Adi|Madhya|Antya)\./);
    expect(facts).toMatch(/Slow grahas in mid-2027 \(sidereal signs\): .*Saturn in/);
    // The free report never sees the member's question: answers are paid, per chart.
    const asked = chartFacts({ id: 'x', full_name: 'రాము', birth_date: '1990-05-15', birth_time: null, birth_place: null, rashi: null, language: 'te', question: 'ఉద్యోగం ఎప్పుడు?' }, '2024-11-01');
    expect(asked).not.toContain('ఉద్యోగం ఎప్పుడు?');
  });

  it('splits long reports under the WhatsApp limit at line breaks', () => {
    const report = Array.from({ length: 120 }, (_, i) => `• వరుస ${i} ${'అ'.repeat(40)}`).join('\n');
    const chunks = whatsappChunks(report);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every(c => c.length <= 3500)).toBe(true);
    expect(chunks.join('\n')).toBe(report);
  });
});

describe('biodata storage', () => {
  beforeEach(() => window.localStorage.clear());

  it('keeps each tab on this phone and reads it back for editing', () => {
    saveBiodata({ marriage: { fullName: 'సీత', birthDate: '1998-02-03' }, job: { skills: 'Excel' } });
    const back = loadBiodata();
    expect(back.marriage['fullName']).toBe('సీత');
    expect(back.job['skills']).toBe('Excel');
  });

  it('ignores damaged saved data instead of crashing', () => {
    window.localStorage.setItem(BIODATA_STORAGE_KEY, '{"marriage":{"fullName":5,"height":"5.6"},"job":"x"}');
    expect(loadBiodata()).toEqual({ marriage: { height: '5.6' }, job: {} });
    window.localStorage.setItem(BIODATA_STORAGE_KEY, 'broken');
    expect(loadBiodata()).toEqual({ marriage: {}, job: {} });
  });

  it('shows dates as DD-MM-YYYY and times on a 12-hour clock; a photo alone is not details', () => {
    expect(displayValue('date', '1998-02-03')).toBe('03-02-1998');
    expect(displayValue('time', '18:05')).toBe('6:05 PM');
    expect(hasDetails({ photo: 'data:image/jpeg;base64,x' })).toBe(false);
    expect(hasDetails({ fullName: 'సీత' })).toBe(true);
  });

  it('keeps removed boxes off the sheet and brings them back on request', () => {
    const values = { fullName: 'సీత', gotram: 'కాశ్యప', [HIDDEN_KEY]: withHidden({}, 'gotram', true) };
    expect(visibleValue(values, 'gotram')).toBe('');
    expect(visibleValue(values, 'fullName')).toBe('సీత');
    expect(visibleValue({ ...values, [HIDDEN_KEY]: withHidden(values, 'gotram', false) }, 'gotram')).toBe('కాశ్యప');
    expect(hasDetails({ gotram: 'కాశ్యప', [HIDDEN_KEY]: 'gotram' })).toBe(false);
  });

  it('saves the member\'s own boxes and ignores damaged ones', () => {
    const values = { [CUSTOM_KEY]: serializeCustom([{ id: 'a', title: 'ఆస్తి వివరాలు', body: '2 ఎకరాలు' }, { id: 'b', title: '', body: '' }]) };
    saveBiodata({ marriage: values, job: {} });
    const back = loadBiodata().marriage;
    expect(customFields(back)).toHaveLength(2);
    expect(filledCustom(back)).toEqual([{ id: 'a', title: 'ఆస్తి వివరాలు', body: '2 ఎకరాలు' }]);
    expect(hasDetails(back)).toBe(true);
    expect(customFields({ [CUSTOM_KEY]: 'broken' })).toEqual([]);
    expect(customFields({ [CUSTOM_KEY]: '[{"id":1},{"id":"x","title":"t","body":"b"}]' })).toEqual([{ id: 'x', title: 't', body: 'b' }]);
  });
});
