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
import { AVATAR_PHOTO, avatarFor, familyGreeting, speechChunks, pickVoice } from '@/lib/family-voice';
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
  it('greets like family', () => {
    expect(familyGreeting('male', 'Srinivas Rao')).toContain('Srinivas అన్నయ్య, బాగున్నావా?');
    expect(familyGreeting('female')).toContain('తిన్నావా అమ్మా?');
  });
  it('prefers a Telugu voice of the avatar gender', () => {
    const voices = [{ lang: 'en-US', name: 'Samantha' }, { lang: 'te-IN', name: 'Google te-IN male' }, { lang: 'te-IN', name: 'Telugu Female (Shruti)' }] as SpeechSynthesisVoice[];
    expect(pickVoice(voices, 'female')?.name).toBe('Telugu Female (Shruti)');
    expect(pickVoice(voices, 'male')?.name).toBe('Google te-IN male');
  });
  it('splits long answers at sentence ends for smooth mobile speech', () => {
    const chunks = speechChunks('అమ్మా బాగున్నావా? '.repeat(20), 60);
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
    expect(memoryFollowUp('అబ్బాయి 10వ తరగతి పరీక్షలు రాస్తున్నాడు', 'అన్నయ్య')).toBe('మొన్న నువ్వు చెప్పావు కదా అన్నయ్య — "అబ్బాయి 10వ తరగతి పరీక్షలు రాస్తున్నాడు". ఇప్పుడు ఎలా ఉంది? అంతా బాగుందా?');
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
  it('home keeps only the compact scoreboard; competition cards moved to /competition', () => {
    for (const removed of ['<AwardsBox', '<ReferralDhamaka', '<ReferralTop3Ticker', '<TopProfileBox', '<SharingImage']) expect(home).not.toContain(removed);
    expect(home).toContain('<HomeScoreboard />');
    expect(readFileSync('src/routes/competition.tsx', 'utf8')).toContain('<AwardsBox />');
  });
  it('the bell redirects to the competition page, and the search bar replaces the vote notice', () => {
    expect(home).toContain('redirectTo="/competition"');
    expect(home).toContain('belowTitle={<SafeSection name="home-ask"><HomeAsk /></SafeSection>}');
    expect(bell).toContain("void navigate({ to: redirectTo, search: { ring: 1 } })");
    expect(readFileSync('src/components/HomeAsk.tsx', 'utf8')).toContain('placeholder="మీకు ఏది కావాలో అడగండి..."');
  });
  it('uses only free browser speech (no paid voice / video APIs)', () => {
    const voice = readFileSync('src/lib/use-family-voice.ts', 'utf8') + readFileSync('src/lib/family-voice.ts', 'utf8');
    expect(voice).toContain('speechSynthesis');
    expect(voice).toContain('webkitSpeechRecognition');
    expect(voice).not.toMatch(/elevenlabs|heygen|d-id|azure|polly|openai/i);
  });
});
