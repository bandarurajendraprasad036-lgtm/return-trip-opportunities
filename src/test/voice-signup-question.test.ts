import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { isRequestNotAnswer } from '@/lib/voice-signup';

describe('questions during voice registration', () => {
  it('treats a question as a question, not as the name, town or mobile', () => {
    expect(isRequestNotAnswer('మంచిర్యాలలో ప్లంబర్ నంబర్ కావాలి', 'name')).toBe(true);
    expect(isRequestNotAnswer('ఈరోజు వాతావరణం ఎలా ఉంది', 'town')).toBe(true);
    expect(isRequestNotAnswer('I need an electrician in Karimnagar', 'name')).toBe(true);
    expect(isRequestNotAnswer('హైదరాబాద్ నుండి మంచిర్యాలకు వాహనం కావాలి', 'mobile')).toBe(true);
  });

  it('accepts real answers', () => {
    expect(isRequestNotAnswer('రమేష్', 'name')).toBe(false);
    expect(isRequestNotAnswer('బండారు రాజేంద్ర ప్రసాద్', 'name')).toBe(false);
    expect(isRequestNotAnswer('మంచిర్యాల', 'town')).toBe(false);
    expect(isRequestNotAnswer('98765 43210', 'mobile')).toBe(false);
  });

  it('answers first, then asks the pending registration question again', () => {
    const card = readFileSync('src/components/FamilyAvatarCard.tsx', 'utf8');
    expect(card).toContain('const answerFirst = !!pendingStep && isRequestNotAnswer(question, pendingStep);');
    expect(card).toContain('if (resume) await signupAsk(resume);');
  });
});
