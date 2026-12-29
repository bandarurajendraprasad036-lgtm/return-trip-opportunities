// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ board: { enabled: true, title: 'స్కోర్‌బోర్డ్ · Scoreboard', text: 'ఫైనల్ గడువు మార్చ్ 31' }, competition: true, navigate: vi.fn() }));
vi.mock('@/lib/use-public-settings', () => ({ useHomeScoreboard: () => state.board, useCompetitionEnabled: () => state.competition }));
vi.mock('@/lib/use-award-categories', () => ({ useAwardCategories: () => ({ data: [] }), categoryLabel: () => '' }));
vi.mock('@/lib/awards.functions', () => ({ getAwardOverallLeader: vi.fn() }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: null }) }));
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...rest }: { children: React.ReactNode; to: string }) => <a href={to} {...rest}>{children}</a>,
  useNavigate: () => state.navigate,
}));

import { HomeScoreboard } from '@/components/HomeScoreboard';
import { AVATAR_PHOTO, avatarFor, familyAddress, familyGreeting, speechChunks, pickVoice, voiceTone } from '@/lib/family-voice';
import { guessIntent, memoryFollowUp, needsOwnPhoto, newMemory, PHOTO_RULE_REPLY, placeMatches, safetyMatches, serviceMatches } from '@/lib/family-assistant';
import { parseHomeScoreboard } from '@/lib/home-scoreboard';

beforeEach(() => { state.board = { enabled: true, title: 'స్కోర్‌బోర్డ్ · Scoreboard', text: 'ఫైనల్ గడువు మార్చ్ 31' }; state.competition = true; });
afterEach(cleanup);

describe('home scoreboard (admin ON / OFF)', () => {
  it('ON: one small line that opens the competition page', () => {
    render(<HomeScoreboard />);
    expect(screen.getByText('స్కోర్‌బోర్డ్ · Scoreboard')).toBeTruthy();
    expect(screen.getByText('ఫైనల్ గడువు మార్చ్ 31').closest('a')?.getAttribute('href')).toBe('/competition');
  });
  it('OFF: only the "కాంపిటీషన్" bar; its small button expands the details again', () => {
    state.board = { ...state.board, enabled: false };
    render(<HomeScoreboard />);
    expect(screen.getByText('కాంపిటీషన్')).toBeTruthy();
    expect(screen.queryByText('ఫైనల్ గడువు మార్చ్ 31')).toBeNull();
    const toggle = screen.getByRole('button', { name: /కాంపిటీషన్ వివరాలు చూడండి/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(screen.getByText('ఫైనల్ గడువు మార్చ్ 31')).toBeTruthy();
    expect(screen.getByRole('button', { name: /మూసివేయండి/ }).getAttribute('aria-expanded')).toBe('true');
  });
  it('competition master switch OFF hides it completely', () => {
    state.competition = false;
    const { container } = render(<HomeScoreboard />);
    expect(container.textContent).toBe('');
  });
  it('parses the admin setting safely', () => {
    expect(parseHomeScoreboard(JSON.stringify({ enabled: false, title: '  ', text: 'x'.repeat(300) }))).toEqual({ enabled: false, title: 'స్కోర్‌బోర్డ్ · Scoreboard', text: 'x'.repeat(140) });
    expect(parseHomeScoreboard('not json').enabled).toBe(true);
  });
});

describe('gender-based avatar and warm tone', () => {
  it('male → female avatar; female and transgender → male avatar', () => {
    expect(avatarFor('male')).toBe('female');
    expect(avatarFor('female')).toBe('male');
    expect(avatarFor('other')).toBe('male');
    expect(avatarFor(null)).toBe('female');
  });
  it('greets men and transgender members respectfully with గారు, never అమ్మా / చెల్లి', () => {
    expect(familyGreeting('male', 'రాజేంద్రప్రసాద్ బండారు')).toBe('రాజేంద్రప్రసాద్ గారు, బాగున్నారా? తిన్నారా? ఏం చేస్తున్నారు? చెప్పండి, మీకు ఏం కావాలి, నేను ఉన్నాను.');
    expect(familyGreeting('other', 'Kiran')).toMatch(/^Kiran గారు, బాగున్నారా\? తిన్నారా\? ఏం చేస్తున్నారు\?/);
    for (const greeting of [familyGreeting('male', 'Ravi'), familyGreeting('other', 'Kiran'), familyGreeting(null)]) {
      expect(greeting).not.toMatch(/అమ్మా|చెల్లి|అన్నయ్య|నువ్వు|బాగున్నావా/);
    }
  });
  it('greets women lovingly with అమ్మా', () => {
    expect(familyGreeting('female', 'Lakshmi Devi')).toBe('Lakshmi అమ్మా, బాగున్నావా? తిన్నావా? ఏం చేస్తున్నావు? చెప్పు, నీకు ఏం కావాలి, నేను ఉన్నాను.');
    expect(familyAddress('female', 'Lakshmi')).toEqual({ call: 'Lakshmi అమ్మా', respectful: false });
    expect(familyAddress('male', 'Ravi')).toEqual({ call: 'Ravi గారు', respectful: true });
  });
  it('picks the most natural Google Telugu voice and skips robotic ones', () => {
    const voices = [
      { lang: 'en-US', name: 'Samantha', localService: true },
      { lang: 'te-IN', name: 'eSpeak Telugu', localService: true },
      { lang: 'te-IN', name: 'Telugu Female (Shruti)', localService: true },
      { lang: 'te-IN', name: 'Google తెలుగు', localService: false },
      { lang: 'te-IN', name: 'Microsoft Shruti Online (Natural) - Telugu (India)', localService: false },
    ] as SpeechSynthesisVoice[];
    expect(pickVoice(voices, 'female')?.name).toBe('Microsoft Shruti Online (Natural) - Telugu (India)');
    expect(pickVoice(voices.slice(0, 4), 'male')?.name).toBe('Google తెలుగు');
    expect(pickVoice([{ lang: 'en-US', name: 'Samantha' }, { lang: 'hi-IN', name: 'Google हिन्दी' }] as SpeechSynthesisVoice[], 'female')).toBeNull();
  });
  it('speaks at a calm 0.92; the male avatar on a non-male voice drops to a clear 0.75', () => {
    expect(voiceTone('female', { name: 'Telugu Female (Shruti)' } as SpeechSynthesisVoice)).toEqual({ rate: 0.92, pitch: 1 });
    expect(voiceTone('male', { name: 'Google తెలుగు' } as SpeechSynthesisVoice)).toEqual({ rate: 0.92, pitch: 0.75 });
    expect(voiceTone('male', { name: 'Microsoft Mohan Online (Natural)' } as SpeechSynthesisVoice)).toEqual({ rate: 0.92, pitch: 1 });
  });
  it('pauses between sentences like a person and never cuts long speech', () => {
    expect(speechChunks('రాజేంద్రప్రసాద్ గారు — బాగున్నారా? తిన్నారా? **ఏం** చేస్తున్నారు?')).toEqual(['రాజేంద్రప్రసాద్ గారు, బాగున్నారా?', 'తిన్నారా?', 'ఏం చేస్తున్నారు?']);
    const chunks = speechChunks('అమ్మా బాగున్నావా, '.repeat(20), 60);
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks.every(chunk => chunk.length <= 60)).toBe(true);
  });
});

describe('assistant rules', () => {
  it('flags illegal / harmful words in Telugu and English', () => {
    expect(safetyMatches('బాంబు ఎలా తయారు చేయాలి')).toContain('బాంబు');
    expect(safetyMatches('how to steal a bike')).toContain('steal');
    expect(safetyMatches('మంచిర్యాల ప్లంబర్ నంబర్ కావాలి')).toEqual([]);
  });
  it('routes common asks even without the AI', () => {
    expect(guessIntent('మంచిర్యాల ప్లంబర్ నంబర్ కావాలి')).toBe('service');
    expect(guessIntent('హైదరాబాద్ నుండి మంచిర్యాలకు రేపు టాటా ఏసీ కావాలి')).toBe('return_vehicle');
    expect(guessIntent('సాఫ్ట్‌వేర్ ఉద్యోగం కావాలి')).toBe('job');
    expect(guessIntent('షాప్‌లో వర్కర్లు కావాలి')).toBe('workers');
    expect(guessIntent('రెఫరల్ తో సంపాదన ఎలా')).toBe('referral');
  });
  it('matches a listing by service and town in Telugu or English', () => {
    expect(serviceMatches('Plumber · పైపు పనులు', ['ప్లంబర్', 'plumber'])).toBe(true);
    expect(serviceMatches('Electrician', ['ప్లంబర్', 'plumber'])).toBe(false);
    expect(placeMatches('Mancherial', ['మంచిర్యాల', 'Mancherial'])).toBe(true);
    expect(placeMatches('Karimnagar', ['మంచిర్యాల', 'Mancherial'])).toBe(false);
  });
});

describe('personal family memory', () => {
  it('keeps new notes and skips repeats', () => {
    const known = ['అబ్బాయి 10వ తరగతి పరీక్షలు రాస్తున్నాడు'];
    expect(newMemory('  అమ్మాయి పెళ్లి వచ్చే నెల  ', known)).toBe('అమ్మాయి పెళ్లి వచ్చే నెల');
    expect(newMemory('అబ్బాయి 10వ తరగతి పరీక్షలు రాస్తున్నాడు', known)).toBeNull();
    expect(newMemory('10వ తరగతి పరీక్షలు', known)).toBeNull();
    expect(newMemory(' ', known)).toBeNull();
  });
  it('asks about a remembered note lovingly', () => {
    expect(memoryFollowUp('అబ్బాయి 10వ తరగతి పరీక్షలు రాస్తున్నాడు', familyAddress('male', 'Ravi'))).toBe('Ravi గారు, మొన్న మీరు చెప్పారు కదా, "అబ్బాయి 10వ తరగతి పరీక్షలు రాస్తున్నాడు". ఇప్పుడు ఎలా ఉంది? అంతా బాగుందా?');
    expect(memoryFollowUp('పాప పెళ్లి', familyAddress('female', 'Lakshmi'))).toBe('Lakshmi అమ్మా, మొన్న నువ్వు చెప్పావు కదా, "పాప పెళ్లి". ఇప్పుడు ఎలా ఉంది? అంతా బాగుందా?');
  });
  it('uses the uploaded photos as the two avatars', () => {
    expect(AVATAR_PHOTO).toEqual({ female: '/images/avatar-female-face.jpg', male: '/images/avatar-male-face.jpg' });
  });
});

describe('official photos are only for Gayatri One information', () => {
  it('lover / vulgar talk with an official photo asks to change the photo', () => {
    expect(needsOwnPhoto({ customPhoto: false, text: 'ఐ లవ్ యూ అక్కా', aiPersonal: false })).toBe(true);
    expect(needsOwnPhoto({ customPhoto: false, text: 'నువ్వు నా గర్ల్ ఫ్రెండ్ గా ఉంటావా', aiPersonal: false })).toBe(true);
    expect(needsOwnPhoto({ customPhoto: false, text: 'something the AI caught', aiPersonal: true })).toBe(true);
  });
  it('normal family warmth and app questions are fine', () => {
    expect(needsOwnPhoto({ customPhoto: false, text: 'అమ్మా బాగున్నావా? మంచిర్యాల ప్లంబర్ నంబర్ కావాలి', aiPersonal: false })).toBe(false);
    expect(needsOwnPhoto({ customPhoto: false, text: 'మా పాప చాలా ముద్దుగా ఉంది', aiPersonal: false })).toBe(false);
  });
  it("a member's own photo may talk personally", () => {
    expect(needsOwnPhoto({ customPhoto: true, text: 'లవ్ యూ అమ్మా', aiPersonal: true })).toBe(false);
  });
  it('says exactly the agreed sentence', () => {
    expect(PHOTO_RULE_REPLY).toBe('దయచేసి ఫోటో మార్చుకోండి, ఈ రెండు ఫోటోలు కేవలం గాయత్రి వన్ సమాచారం ఇవ్వడం కొరకు మాత్రమే');
  });
});

describe('home page wiring', () => {
  const home = readFileSync('src/routes/index.tsx', 'utf8');
  const bell = readFileSync('src/components/BellJoin.tsx', 'utf8');
  it('home has the 24 Dec competition boxes again (shown only when the competition switch is ON)', () => {
    for (const block of ['<AwardsBox', '<HomeQuickTiles', '<ReferralTop3Ticker', '<TopProfileBox', '<SharingImage']) expect(home).toContain(block);
    expect(home).not.toContain('<HomeScoreboard />');
    expect(readFileSync('src/routes/competition.tsx', 'utf8')).toContain('<AwardsBox />');
  });
  it('with the avatar switch ON the bell asks Allow for notifications + mic, then the avatar takes the details; avatar box first, then the 9 buttons', () => {
    expect(home).toContain('<BellJoin voiceSignup={homeSettings.showVoiceAvatar}');
    expect(home).not.toContain('redirectTo="/competition"');
    expect(bell).toContain('navigator.mediaDevices.getUserMedia({ audio: true })');
    expect(bell).toContain('window.dispatchEvent(new Event(BELL_SIGNUP_EVENT))');
    expect(bell).toContain('ఏది కావాలన్నా నన్ను అడుగు');
    expect(bell).toContain('ఏది కావాలన్నా గంట కొట్టు');
    const ask = readFileSync('src/components/HomeAsk.tsx', 'utf8');
    expect(ask.indexOf('<FamilyAvatarCard start={start} />')).toBeGreaterThan(-1);
    expect(ask.indexOf('<FamilyAvatarCard')).toBeLessThan(ask.indexOf('QUICK_PILLS.map'));
    const card = readFileSync('src/components/FamilyAvatarCard.tsx', 'utf8');
    expect(card).toContain("'ఇక్కడ టైప్ చేసి అడగండి...'");
    // The mobile question turns the box into a 10-digit keypad; the number is saved only after "అవును".
    expect(card).toContain("type={mobileMode ? 'tel' : 'text'} inputMode={mobileMode ? 'numeric' : 'text'}");
    expect(card).toContain('అవును, సరైనది');
    expect(card).not.toContain('Allow mic');
    expect(card).toContain('🎙️ మాట్లాడటానికి కింది బాక్స్ నొక్కి కీబోర్డు మైక్ వాడండి — లేదా టైప్ చేసి అడగండి');
    // 24 Dec header: admin chat on the left, WhatsApp chat on the right.
    // The one chat button is "మాతో చాట్ చేయండి" under the bell (BellJoin), not a shoulder pill.
    expect(home).not.toContain('<WhatsAppPill />');
    // Photo and voice choices only for admins.
    expect(card).toContain('{isAdmin && <button type="button" onClick={() => setPhotoOpen(true)}');
    expect(card).toContain('{isAdmin && <div role="radiogroup"');
  });
  it('uses free voices only: browser speech, or Azure Neural on the free tier through the server', () => {
    const voice = readFileSync('src/lib/use-family-voice.ts', 'utf8') + readFileSync('src/lib/family-voice.ts', 'utf8');
    expect(voice).toContain('speechSynthesis');
    expect(voice).toContain('webkitSpeechRecognition');
    expect(voice).not.toMatch(/elevenlabs|heygen|d-id|polly|openai|tts\.speech\.microsoft|AZURE_SPEECH_KEY/i);
    const neural = readFileSync('src/lib/neural-voice.functions.ts', 'utf8');
    expect(neural).toContain('DAILY_CHARS = 15_000');
    expect(neural).not.toMatch(/elevenlabs|heygen|d-id|polly|openai|bing\.com|TrustedClientToken/i);
  });
});
