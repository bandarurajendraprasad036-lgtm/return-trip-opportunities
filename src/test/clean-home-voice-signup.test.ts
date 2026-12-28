import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_HOME_SETTINGS, parseHomeSettings } from '@/lib/home-settings';
import { placeMatches, placeSkeleton, placeStems } from '@/lib/family-assistant';
import { BELL_FIRST, cleanSpoken, isRequestNotAnswer, missingSteps, parseMobile, SIGNUP_ASK, signupDoneLine } from '@/lib/voice-signup';
import { googleVoice } from '@/lib/family-languages';
import { QUICK_PILLS } from '@/lib/quick-pills';

describe('clean home', () => {
  it('home is back to the 24 Dec layout: every vehicle, job and service box shows again', () => {
    const listings = readFileSync('src/components/HomeListings.tsx', 'utf8');
    expect(listings).not.toContain('oldBoxes');
    expect(listings).toContain('settings.showVehicles && (');
    expect(listings).toContain('settings.showJobs && (');
    expect(listings).toContain('settings.showServices && (');
    const home = readFileSync('src/routes/index.tsx', 'utf8');
    // The referral dhamaka now opens from its small box beside today's tithi (HomeQuickTiles).
    for (const block of ['<SetupGuide />', '<HomeQuickTiles />', '<AwardsBox />', '<TopProfileBox compact />', '<DailyWelcome />', '<WhatsAppPill />']) expect(home).toContain(block);
    expect(readFileSync('src/routes/_authenticated/admin.tsx', 'utf8')).not.toContain('<AdminHomeSections />');
  });

  it('keeps the voice avatar code but OFF until the admin switches it ON', () => {
    expect(DEFAULT_HOME_SETTINGS.showVoiceAvatar).toBe(false);
    expect(parseHomeSettings(JSON.stringify({ showJobs: true })).showVoiceAvatar).toBe(false);
    expect(parseHomeSettings(JSON.stringify({ showVoiceAvatar: true })).showVoiceAvatar).toBe(true);
    expect(readFileSync('src/routes/_authenticated/admin-settings.tsx', 'utf8')).toContain("key: 'showVoiceAvatar'");
    const home = readFileSync('src/routes/index.tsx', 'utf8');
    expect(home).toContain('<BellJoin voiceSignup={homeSettings.showVoiceAvatar}');
    expect(home).toContain('homeSettings.showVoiceAvatar ? <SafeSection name="home-ask"><HomeAsk /></SafeSection> : undefined');
  });

  it('stacks the quick buttons in a column under a black and gold search box', () => {
    const ask = readFileSync('src/components/HomeAsk.tsx', 'utf8');
    expect(ask).toContain('className="flex flex-col gap-2"');
    expect(ask).not.toContain('overflow-x-auto');
    expect(ask).not.toContain('bg-on-royal');
    expect(readFileSync('src/styles.css', 'utf8')).toContain('--gold-metal: #d4af37');
  });

  it('offers the nine quick-tap pills under the search bar', () => {
    expect(QUICK_PILLS.map(pill => pill.label)).toEqual(['పని కావాలి', 'పని ఇస్తాను', 'వెహికల్ కావాలి', 'రిటర్న్ వెహికల్', 'కార్ బుకింగ్', 'ప్లంబర్ కావాలి', 'ఎలక్ట్రీషియన్', 'ఏసీ మెకానిక్', 'సర్వీస్ ప్రొవైడర్']);
    expect(readFileSync('src/components/HomeAsk.tsx', 'utf8')).toContain('QUICK_PILLS.map');
  });
});

describe('town matching with small spelling differences', () => {
  it('matches Telugu, English and misspelt town names', () => {
    expect(placeSkeleton('Mancherial')).toBe(placeSkeleton('Mancheriyal'));
    expect(placeMatches('Mancherial', ['మంచిర్యాలలో'])).toBe(true);
    expect(placeMatches('Mancheriyal', ['Mancherial'])).toBe(true);
    expect(placeMatches('Bellampalli', ['Belampally'])).toBe(true);
    expect(placeMatches('Karimnagar', ['Mancherial'])).toBe(false);
  });

  it('pre-filters the database with short stems in both scripts', () => {
    const stems = placeStems(['మంచిర్యాల', 'Mancheriyal']);
    expect(stems).toContain('Man');
    expect(stems.length).toBeGreaterThan(1);
  });

  it('keeps Telugu vowel signs, so a town saved in Telugu script is found', () => {
    const stems = placeStems(['మంచిర్యాల']);
    expect(stems).toContain('మంచ');
    expect(stems).not.toContain('మచర');
    expect(stems.some(stem => 'మంచిర్యాల'.includes(stem))).toBe(true);
  });
});

describe('voice registration', () => {
  it('bell first, then name → mobile → work → town, only for what is missing', () => {
    expect(BELL_FIRST).toBe('నమస్కారం అండి! ముందుగా పైన ఉన్న గంట (🔔) కొట్టి Allow నొక్కండి — ఆ తర్వాత మీ పేరు ఏమిటో చెప్పండి?');
    expect(missingSteps(false, null)).toEqual(['name', 'mobile', 'category', 'town']);
    expect(missingSteps(true, { full_name: 'రమేష్', location: 'మంచిర్యాల', phone: '9876543210', work_category: 'డ్రైవర్' })).toEqual([]);
    expect(missingSteps(true, { full_name: 'రమేష్', location: '', phone: null })).toEqual(['mobile', 'category', 'town']);
    expect(SIGNUP_ASK.mobile('రమేష్')).toBe('ధన్యవాదాలు రమేష్ గారు! ఇప్పుడు మీ మొబైల్ నంబర్ చెప్పండి?');
    expect(SIGNUP_ASK.category('')).toBe('మీరు ఏం పని చేస్తారు? (డ్రైవర్/వెహికల్ ఓనర్, ప్లంబర్, ఎలక్ట్రీషియన్, షాప్ ఓనర్, లేదా ఉద్యోగం కావాలా?)');
    expect(SIGNUP_ASK.town('')).toBe('మీ ఊరు / ఏరియా ఏది?');
    expect(signupDoneLine('రమేష్')).toBe('మీ వివరాలు నమోదయ్యాయి రమేష్ గారు! ఇప్పుడు మీకు ఏం కావాలన్నా నన్ను అడగండి!');
    // "ఉద్యోగం కావాలి" is the answer to the work question, not a new request.
    expect(isRequestNotAnswer('ఉద్యోగం కావాలి', 'category')).toBe(false);
    expect(isRequestNotAnswer('మంచిర్యాలలో ప్లంబర్ నంబర్ కావాలి', 'name')).toBe(true);
  });

  it('saves the account without an OTP but never opens another account by a spoken number', () => {
    const signup = readFileSync('src/lib/voice-signup.ts', 'utf8');
    expect(signup).toContain('supabase.auth.signInAnonymously(');
    expect(signup).not.toMatch(/signInAnonymously\(\{[^}]*phone/);
    expect(signup).toContain("supabase.rpc('record_my_bell', { _mobile: draft.mobile })");
    expect(signup).toContain('if (taken && created) await supabase.auth.signOut()');
  });

  it('understands spoken names, towns and mobile numbers', () => {
    expect(cleanSpoken('నా పేరు రమేష్ అండి', 60)).toBe('రమేష్');
    expect(cleanSpoken('మా ఊరు మంచిర్యాల', 80)).toBe('మంచిర్యాల');
    expect(parseMobile('98765 43210')).toBe('9876543210');
    expect(parseMobile('+91 98765-43210')).toBe('9876543210');
    expect(parseMobile('తొమ్మిది ఎనిమిది ఏడు ఆరు ఐదు నాలుగు మూడు రెండు ఒకటి సున్నా')).toBe('9876543210');
    expect(parseMobile('12345')).toBeNull();
    expect(parseMobile('1234567890')).toBeNull();
  });
});

describe('Google Cloud voices', () => {
  it('uses the Chirp 3 HD voices (Google has no te-IN Neural2)', () => {
    expect(googleVoice('te', 'female')).toBe('te-IN-Chirp3-HD-Kore');
    expect(googleVoice('te', 'male')).toBe('te-IN-Chirp3-HD-Charon');
    expect(googleVoice('or', 'male')).toBeNull();
    const server = readFileSync('src/lib/neural-voice.functions.ts', 'utf8');
    expect(server).toContain("process.env['GOOGLE_TTS_API_KEY']");
    expect(server).toContain('https://texttospeech.googleapis.com/v1/text:synthesize');
  });
});
