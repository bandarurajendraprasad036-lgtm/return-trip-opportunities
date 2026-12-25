import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_HOME_SETTINGS, parseHomeSettings } from '@/lib/home-settings';
import { placeMatches, placeSkeleton, placeStems } from '@/lib/family-assistant';
import { cleanSpoken, missingSteps, parseMobile, SIGNUP_ASK } from '@/lib/voice-signup';
import { googleVoice } from '@/lib/family-languages';
import { QUICK_PILLS } from '@/lib/quick-pills';

describe('clean home', () => {
  it('hides the 8 old big boxes until the admin switches them ON', () => {
    expect(DEFAULT_HOME_SETTINGS.showOldBoxes).toBe(false);
    expect(parseHomeSettings(JSON.stringify({ showJobs: true })).showOldBoxes).toBe(false);
    expect(parseHomeSettings(JSON.stringify({ showOldBoxes: true })).showOldBoxes).toBe(true);
    const listings = readFileSync('src/components/HomeListings.tsx', 'utf8');
    expect(listings.match(/oldBoxes && \(?settings\./g)?.length).toBe(5);
    expect(readFileSync('src/routes/_authenticated/admin-settings.tsx', 'utf8')).toContain("key: 'showOldBoxes'");
  });

  it('keeps only the bell, voice search, quick buttons and two videos ON by default', () => {
    const on = Object.entries(DEFAULT_HOME_SETTINGS.sections).filter(([, value]) => value).map(([key]) => key);
    expect(on).toEqual(['video1', 'video2']);
    // Settings saved before this switch panel existed still parse with every extra block OFF.
    expect(parseHomeSettings(JSON.stringify({ showLocation: true, showJobs: true })).sections.areaBox).toBe(false);
    expect(parseHomeSettings(JSON.stringify({ sections: { routeSearch: true } })).sections).toMatchObject({ routeSearch: true, jobsOffer: false, video1: true });
    expect(readFileSync('src/routes/_authenticated/admin.tsx', 'utf8')).toMatch(/<\/AdminFoldSearch>\s*<AdminHomeSections \/>/);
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
});

describe('voice registration', () => {
  it('asks name, town and mobile in order, only for what is missing', () => {
    expect(missingSteps(false, null)).toEqual(['name', 'town', 'mobile']);
    expect(missingSteps(true, { full_name: 'రమేష్', location: 'మంచిర్యాల', phone: '9876543210' })).toEqual([]);
    expect(missingSteps(true, { full_name: 'రమేష్', location: '', phone: null })).toEqual(['town', 'mobile']);
    expect(SIGNUP_ASK.name('')).toBe('నమస్కారం అండీ, చెప్పండి మీ పేరు ఏం పేరండి?');
    expect(SIGNUP_ASK.town('రమేష్')).toBe('సరే రమేష్ గారు, మీ ఊరు లేదా ఏరియా పేరు చెప్పండి?');
    expect(SIGNUP_ASK.mobile('')).toContain('మొబైల్ నంబర్ చెప్పండి మరియు పైన ఉన్న గంట (Bell) కొట్టండి');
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
