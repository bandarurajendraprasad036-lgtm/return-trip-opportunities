import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { GUIDE_THANKS, guideGreeting, guideKind, guideRequest, nextGuide } from '@/lib/voice-guide';
import { QUICK_PILLS } from '@/lib/quick-pills';

describe('avatar 3-step mic conversation', () => {
  it('step 1 greets by name and asks what is needed', () => {
    expect(guideGreeting('రమేష్')).toBe('నమస్కారం రమేష్ గారు, బాగున్నారా? మీకు ఏం కావాలి? వెహికల్, రిటర్న్ వెహికల్, ప్లంబర్, ఎలక్ట్రీషియన్, లేదా జాబ్?');
    expect(guideGreeting('')).toContain('నమస్కారం అండీ');
  });

  it('understands the need', () => {
    expect(guideKind('వెహికల్ కావాలి')).toBe('vehicle');
    expect(guideKind('రిటర్న్ వెహికల్ కావాలి')).toBe('return');
    expect(guideKind('ప్లంబర్')).toBe('plumber');
    expect(guideKind('ఎలక్ట్రీషియన్ కావాలి')).toBe('electrician');
    expect(guideKind('జాబ్ కావాలి')).toBe('job');
    expect(guideKind('జాబ్ ఇస్తాను')).toBe('hire');
    expect(guideKind('నా దగ్గర పని ఉంది')).toBe('hire');
    expect(guideKind('ఎలా ఉన్నారు')).toBeNull();
  });

  it('step 2 asks tonnage and route for vehicles, the town for the rest', () => {
    const vehicle = nextGuide({ step: 'kind' }, 'వెహికల్ కావాలి');
    expect('say' in vehicle && vehicle.say).toContain('టన్నుల');
    expect('say' in vehicle && vehicle.state).toEqual({ step: 'details', kind: 'vehicle' });
    const plumber = nextGuide({ step: 'kind' }, 'ప్లంబర్ కావాలి');
    expect('say' in plumber && plumber.say).toContain('ఏ ఊరిలో ప్లంబర్');
    expect(nextGuide({ step: 'kind' }, 'ఈరోజు వాతావరణం ఎలా ఉంది')).toEqual({ free: true });
  });

  it('step 3 sends the same request as the quick button, with the details', () => {
    const pill = (id: string) => QUICK_PILLS.find(p => p.id === id)!.ask;
    expect(nextGuide({ step: 'details', kind: 'plumber' }, 'మంచిర్యాల')).toEqual({ send: `మంచిర్యాల లో ${pill('plumber')}` });
    expect(guideRequest('vehicle', 'రెండు టన్నులు హైదరాబాద్ నుండి మంచిర్యాల')).toBe(`రెండు టన్నులు హైదరాబాద్ నుండి మంచిర్యాల, ${pill('vehicle')}`);
    expect(guideRequest('return', 'హైదరాబాద్ నుండి మంచిర్యాల')).toContain(pill('return'));
    expect(guideRequest('job', 'కరీంనగర్')).toBe(`కరీంనగర్ లో ${pill('work')}`);
    expect(guideRequest('hire', 'కరీంనగర్')).toBe(`కరీంనగర్ లో ${pill('hire')}`);
  });

  it('does not ask again when the place was already said', () => {
    expect(nextGuide({ step: 'kind' }, 'మంచిర్యాలలో ప్లంబర్ కావాలి')).toEqual({ send: 'మంచిర్యాలలో ప్లంబర్ కావాలి' });
    expect(nextGuide({ step: 'kind' }, 'హైదరాబాద్ నుండి మంచిర్యాలకు వెహికల్ కావాలి')).toEqual({ send: 'హైదరాబాద్ నుండి మంచిర్యాలకు వెహికల్ కావాలి' });
  });

  it('closes with the thank-you line only once the old flow has shown numbers or sent the notification', () => {
    expect(GUIDE_THANKS).toBe('ధన్యవాదాలు అండి! మీ అవసరానికి తగ్గట్టుగా నంబర్లను చూపిస్తున్నాను మరియు మన దగ్గర రిజిస్టర్ అయిన సంబంధిత సభ్యులందరికీ ఇప్పుడే నోటిఫికేషన్ పంపాను!');
    const card = readFileSync('src/components/FamilyAvatarCard.tsx', 'utf8');
    expect(card).toContain('if (thanks && !gated && outcome?.ok)');
    expect(card).toContain(': thanks && found.length ? GUIDE_THANKS');
    expect(card).toContain("if (start.mode === 'voice' && voice.canListen) await guideHello();");
  });
});
