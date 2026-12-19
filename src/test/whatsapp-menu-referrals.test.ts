import { describe, expect, it } from 'vitest';
import { classify, extractPhones, webhookSim } from '../../api/whatsapp-webhook';
import { APP_GUIDE_STEPS, DAILY_MENU_BLOCK, DEFAULT_HI_REPLY, VEHICLE_REMINDER, hiReplyText, menuReplyText, referralThanks } from '../../api/_whatsapp-config';
import { NOT_SUBSCRIBED_MESSAGE, SUBSCRIBED_MESSAGE } from '../../api/cron-daily-work';

describe('8-option WhatsApp menu', () => {
  it('sends the exact welcome menu on Hi', () => {
    expect(DEFAULT_HI_REPLY).toBe(`నమస్కారం! 🙏 గాయత్రి వన్ (Gayatri One) కి స్వాగతం!

1️⃣ రిటర్న్ వెహికల్స్ / కార్లు & గూడ్స్ ఆటోలు (Up to 70% Discount)
2️⃣ లోకల్ గూడ్స్ వెహికల్స్
3️⃣ వెహికల్ డ్రైవర్లు & లారీ యజమానులు
4️⃣ పని కావాలి (Jobs)
5️⃣ పని ఇస్తాను (Hire)
6️⃣ సర్వీస్ ప్రొవైడర్లు (ఎలక్ట్రీషియన్ / ప్లంబర్ / మెకానిక్)
7️⃣ వ్యాపారస్తులు & షాపులు
8️⃣ యాప్ ఎలా వాడాలి & పూర్తి వివరాలు

👇 మీకు ఏ వివరాలు కావాలి? ఈ పై వాటిలో నంబర్ (1 నుండి 8) టైప్ చేసి పంపండి:`);
  });

  it('answers 1-8 with that option saved video and the site (1-minute video when none saved)', () => {
    const saved = menuReplyText({ menu: { '4': 'https://youtu.be/jobs' } }, '4');
    expect(saved).toContain('4️⃣ పని కావాలి (Jobs)');
    expect(saved).toContain('https://youtu.be/jobs');
    expect(saved).toContain('https://www.gayatrione.com');
    expect(menuReplyText({}, '7')).toContain('https://youtube.com/shorts/2CyZUshmrrU');
  });

  it('puts the menu, the 1-minute video and the site in every 8 AM WhatsApp message', () => {
    for (const text of [SUBSCRIBED_MESSAGE, NOT_SUBSCRIBED_MESSAGE, VEHICLE_REMINDER]) {
      expect(text).toContain(DAILY_MENU_BLOCK);
      expect(text).toContain('https://youtube.com/shorts/2CyZUshmrrU?si=9qq3llD4CcI_Jr9r');
      expect(text).toContain('https://www.gayatrione.com');
      expect(text).toContain('NO');
    }
  });

  it('puts the 3-step guide right below the menu on Hi, with the reply to 8 and in every 8 AM message', () => {
    expect(hiReplyText({})).toBe(`${DEFAULT_HI_REPLY}\n\n${APP_GUIDE_STEPS}`);
    expect(hiReplyText({ hiReply: 'Admin menu' })).toBe(`Admin menu\n\n${APP_GUIDE_STEPS}`);
    expect(menuReplyText({}, '8')).toContain(APP_GUIDE_STEPS);
    expect(menuReplyText({}, '1')).not.toContain(APP_GUIDE_STEPS);
    expect(DAILY_MENU_BLOCK).toContain('టైప్ చేసి పంపండి:\n\n📌 గాయత్రి వన్ (Gayatri One) వాడే సులభమైన 3 స్టెప్స్:');
    for (const text of [SUBSCRIBED_MESSAGE, NOT_SUBSCRIBED_MESSAGE]) expect(text).toContain(APP_GUIDE_STEPS);
    expect(APP_GUIDE_STEPS.split('\n')).toHaveLength(4);
  });

  it('tells the New SIM webhook apart from the main one', () => {
    expect(webhookSim({ sim: '2' })).toBe('second');
    expect(webhookSim({ sim: ['2'] })).toBe('second');
    expect(webhookSim({})).toBe('main');
    expect(webhookSim(undefined)).toBe('main');
  });

  it('opts out on NO / STOP in any case', () => {
    for (const word of ['NO', 'No', 'stop', 'STOP.', 'వద్దు']) expect(classify(word, false)).toBe('opt_out');
  });

  it('greets back on common greetings', () => {
    for (const word of ['Hi', 'Hai', 'Good morning', 'నమస్తే', 'Namaskaram']) expect(classify(word, false)).toBe('hi');
  });

  it('understands 1-8, keycap emoji and greetings', () => {
    expect(classify('5', false)).toBe('menu_5');
    expect(classify('8️⃣', false)).toBe('menu_8');
    expect(classify(' 7 ', false)).toBe('menu_7');
    expect(classify('9', false)).toBe('none');
    expect(classify('Hello', false)).toBe('hi');
    expect(classify('హాయ్', false)).toBe('hi');
  });

  it('sends the payment link and the vehicle guide on the right words', () => {
    expect(classify('పేమెంట్ చేస్తాను', false)).toBe('pay');
    expect(classify('Pay', false)).toBe('pay');
    expect(classify('749', false)).toBe('pay');
    expect(classify('subscribe now', false)).toBe('pay');
    expect(classify('తెలియదు', false)).toBe('dont_know');
    expect(classify('పోస్ట్ ఎలా పెట్టాలి?', false)).toBe('dont_know');
    expect(classify('NO', false)).toBe('opt_out');
  });
});

describe('referral numbers', () => {
  it('finds 10-digit Indian mobiles in any common format, each once, at most 10', () => {
    expect(extractPhones('98765 43210, +91-9123456789\n09000000001 and 9876543210')).toEqual(['9876543210', '9123456789', '9000000001']);
    expect(extractPhones('call 12345 or 5876543210')).toEqual([]);
    expect(extractPhones(Array.from({ length: 12 }, (_, i) => `90000000${String(i).padStart(2, '0')}`).join(' '))).toHaveLength(10);
    expect(classify('9876543210 9123456789', false)).toBe('referrals');
  });

  it('asks for as many new numbers as were already known', () => {
    expect(referralThanks({ new: 2, duplicate: 3, limited: 0 })).toBe('ధన్యవాదాలు అన్నయ్యా! 2 కొత్త నంబర్లు నమోదయ్యాయి. 3 నంబర్లు ఇప్పటికే మా దగ్గర ఉన్నాయి. దయచేసి మరో 3 కొత్త నంబర్లు పంపగలరా?');
    expect(referralThanks({ new: 5, duplicate: 0, limited: 0 })).toContain('5 కొత్త నంబర్లు నమోదయ్యాయి');
    expect(referralThanks({ new: 0, duplicate: 0, limited: 4 })).toContain('రేపు');
  });
});
