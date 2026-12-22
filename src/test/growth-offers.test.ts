import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_GROWTH, DEFAULT_JOBS_OFFER, DEFAULT_REFERRAL_RULE, DEFAULT_REFERRAL_TITLE, DEFAULT_VOTER_OFFER, growthSchema, top3Message,
} from '@/lib/growth-offers';

describe('growth offers defaults', () => {
  it('uses the exact requested texts', () => {
    expect(DEFAULT_REFERRAL_TITLE).toBe('🏆 గాయత్రి వన్ మెగా రిఫరల్ ధమాకా — మొత్తం ₹22,500 ప్రైజ్ మనీ!');
    expect(DEFAULT_GROWTH.referral.prizes).toEqual(['🥇 1st Prize: ₹10,000', '🥈 2nd Prize: ₹7,500', '🥉 3rd Prize: ₹5,000']);
    expect(DEFAULT_REFERRAL_RULE).toContain('కనీసం 200 మందిని నిజంగా రిఫర్ చేసిన వారిలో టాప్ 3');
    expect(DEFAULT_VOTER_OFFER).toContain('₹750 విలువైన LIFETIME మెంబర్‌షిప్ FREE!');
    expect(DEFAULT_JOBS_OFFER).toContain('6 నెలల్లో 3 సార్లు (₹6,000 విలువైన)');
    expect(growthSchema.safeParse(DEFAULT_GROWTH).success).toBe(true);
  });

  it('never mentions a one-year limit to job seekers on the site', () => {
    expect(DEFAULT_JOBS_OFFER).not.toMatch(/1 Year|సంవత్సరం/i);
    for (const file of ['src/components/OfferBanners.tsx', 'src/routes/_authenticated/post.new.tsx', 'src/routes/work.tsx']) {
      expect(readFileSync(file, 'utf8')).not.toMatch(/1 Year|365|సంవత్సరం/);
    }
  });

  it('builds the top 3 broadcast with medals, places and the site link', () => {
    const rows = [
      { rank: 1, count: 230, name: 'Ravi', place: 'SR College', mobile_last4: '1234', photo: '' },
      { rank: 2, count: 210, name: 'Sita', place: '', mobile_last4: '', photo: '' },
      { rank: 3, count: 205, name: 'Kiran', place: 'Kiran Kirana', mobile_last4: '9', photo: '' },
      { rank: 4, count: 100, name: 'Extra', place: '', mobile_last4: '', photo: '' },
    ];
    const text = top3Message(rows);
    expect(text).toContain('🥇 Ravi (SR College) — 230 రిఫరల్స్');
    expect(text).toContain('🥈 Sita — 210 రిఫరల్స్');
    expect(text).toContain('🥉 Kiran (Kiran Kirana) — 205 రిఫరల్స్');
    expect(text).not.toContain('Extra');
    expect(text).toContain('https://www.gayatrione.com');
    expect(top3Message([])).toBe('');
  });
});
