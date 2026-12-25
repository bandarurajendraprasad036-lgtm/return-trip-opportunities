import { describe, expect, it } from 'vitest';
import { callFor, FAMILY_LANGS, LANG_VOICE, line, neuralVoice, PHOTO_RULE, shareMessage, variedGreeting } from '@/lib/family-languages';
import { needsDecency } from '@/lib/family-assistant';
import { pickVoice } from '@/lib/family-voice';
import { cachedAudio, cacheKey, keepAudio, neuralSsml } from '@/lib/neural-voice.functions';

describe('multi-language family avatar', () => {
  it('greets afresh each time, respectfully for men and lovingly for women', () => {
    const male = [0, 1, 2].map(turn => variedGreeting('te', 'male', 'రాజేంద్రప్రసాద్ బండారు', turn));
    expect(new Set(male).size).toBe(3);
    expect(male[0]).toBe('చెప్పండి రాజేంద్రప్రసాద్ గారు, ఏం చేద్దాం? బాగున్నారా?');
    expect(male[1]).toBe('నమస్కారం రాజేంద్రప్రసాద్ గారు, ఎలా ఉన్నారు? ఏం సహాయం కావాలి?');
    for (const greeting of male) expect(greeting).not.toMatch(/అమ్మా|చెల్లి|నువ్వు|ఉన్నావు/);
    expect(variedGreeting('te', 'female', 'Lakshmi', 0)).toBe('చెప్పండి Lakshmi అమ్మా, ఎలా ఉన్నావు?');
    expect(variedGreeting('te', 'other', 'Kiran', 4)).toContain('Kiran గారు');
  });

  it('greets in the chosen language with its respectful form', () => {
    expect(variedGreeting('hi', 'male', 'Ravi Kumar', 0)).toBe('नमस्ते Ravi जी, कैसे हैं आप? बताइए, क्या मदद करूँ?');
    expect(variedGreeting('en', null, null, 2)).toBe('Tell me, how are you doing? What do you need?');
    expect(variedGreeting('or', 'female', 'Sita', 0)).toMatch(/^ନମସ୍କାର Sita,/);
    expect(callFor('kn', 'male', 'Ravi')).toBe('Ravi ಅವರೇ');
  });

  it('maps every language to Microsoft Neural voices by gender', () => {
    expect(neuralVoice('te', 'female')).toBe('te-IN-ShrutiNeural');
    expect(neuralVoice('te', 'male')).toBe('te-IN-MohanNeural');
    expect(neuralVoice('or', 'female')).toBe('or-IN-SubhasiniNeural');
    expect(neuralVoice('or', 'male')).toBe('or-IN-SukantNeural');
    expect(neuralVoice('bn', 'male')).toBe('bn-IN-BashkarNeural');
    expect(neuralVoice('hi', 'male')).toBe('hi-IN-MadhurNeural');
    for (const lang of FAMILY_LANGS) {
      expect(LANG_VOICE[lang].female.startsWith(LANG_VOICE[lang].locale)).toBe(true);
      expect(LANG_VOICE[lang].male.startsWith(LANG_VOICE[lang].locale)).toBe(true);
      expect(line(lang, 'shareGate')).toMatch(/10/);
      expect(PHOTO_RULE[lang].length).toBeGreaterThan(10);
    }
  });

  it('builds safe SSML with the calm 0.92 pace and breaths between sentences', () => {
    const ssml = neuralSsml('బాగున్నారా? <b>తిన్నారా</b> & ఏం చేస్తున్నారు?', 'te-IN', 'te-IN-MohanNeural');
    expect(ssml).toContain('<voice name="te-IN-MohanNeural"><prosody rate="-8%">');
    expect(ssml).toContain('బాగున్నారా?<break time="250ms"/>&lt;b&gt;తిన్నారా&lt;/b&gt; &amp;');
    expect(ssml).not.toContain('<b>');
  });

  it('says the WhatsApp rule and the unlocked line exactly', () => {
    expect(line('te', 'shareGate')).toBe('మా సేవలు మీరు మరొక 10 వాట్సాప్‌ గ్రూపులకు షేర్ చేయండి. ఆ తర్వాత మీ సేవలు కంటిన్యూ అవుతాయి.');
    expect(line('te', 'unlocked', 'ప్లంబర్స్')).toMatch(/^మీకు సంబంధించిన ప్లంబర్స్ మా దగ్గర లిస్టులో ఉన్నారు చూడండి, మీరు కాల్ చేయండి\. అలాగే ఆ ప్రాంతంలో ఉన్న వారందరికీ ఆటోమేటిక్‌గా బెల్ నోటిఫికేషన్ వెళ్లడం జరిగింది/);
    expect(line('te', 'unlocked')).toContain('వెహికల్ ఓనర్స్');
    expect(shareMessage('en', 'https://gayatrione.com')).toMatch(/https:\/\/gayatrione\.com$/);
  });

  it('caches spoken audio by text and voice, dropping the oldest beyond the limit', () => {
    const greeting = cacheKey('  చెప్పండి   గారు ', 'te', 'te-IN-MohanNeural');
    expect(greeting).toBe(cacheKey('చెప్పండి గారు', 'te', 'te-IN-MohanNeural'));
    expect(greeting).not.toBe(cacheKey('చెప్పండి గారు', 'te', 'te-IN-ShrutiNeural'));
    keepAudio(greeting, 'data:audio/mpeg;base64,AAA');
    expect(cachedAudio(greeting)).toBe('data:audio/mpeg;base64,AAA');
    for (let index = 0; index < 300; index += 1) keepAudio(`k${index}`, 'x');
    expect(cachedAudio(greeting)).toBeNull();
    expect(cachedAudio('k299')).toBe('x');
  });

  it('keeps own-photo talk decent', () => {
    expect(line('te', 'decentOnly')).toBe('క్షమించండి, మనం మర్యాదపూర్వకమైన మరియు సురక్షితమైన విషయాలు మాత్రమే మాట్లాడుకుందాం.');
    expect(needsDecency({ customPhoto: true, text: 'you are so sexy', aiIndecent: false, aiImpersonation: false })).toBe(true);
    expect(needsDecency({ customPhoto: true, text: 'అమ్మా, ఈరోజు ఏం వండావు?', aiIndecent: false, aiImpersonation: false })).toBe(false);
    expect(needsDecency({ customPhoto: true, text: 'talk like a film hero', aiIndecent: false, aiImpersonation: true })).toBe(true);
    expect(needsDecency({ customPhoto: true, text: 'I live in Essex', aiIndecent: false, aiImpersonation: false })).toBe(false);
    expect(needsDecency({ customPhoto: false, text: 'sexy', aiIndecent: true, aiImpersonation: false })).toBe(false);
  });

  it('picks a browser voice of the reply language, Indian English first', () => {
    const voices = [
      { lang: 'en-US', name: 'Google US English' }, { lang: 'en-IN', name: 'Google English India' },
      { lang: 'hi-IN', name: 'Google हिन्दी' }, { lang: 'or-IN', name: 'Microsoft Sukant Online (Natural) - Odia (India)' },
    ] as SpeechSynthesisVoice[];
    expect(pickVoice(voices, 'female', 'en')?.lang).toBe('en-IN');
    expect(pickVoice(voices, 'male', 'or')?.name).toContain('Sukant');
    expect(pickVoice(voices, 'female', 'ta')).toBeNull();
  });
});
