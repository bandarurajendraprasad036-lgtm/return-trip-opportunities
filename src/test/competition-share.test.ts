import { describe, expect, it } from 'vitest';
import { SITE_LINK, voteShareText, whatsappShareUrl } from '@/lib/competition-boxes';
import { categoryPrize } from '@/lib/use-award-categories';

describe('competition WhatsApp share', () => {
  const title = '🏏 మీ ఫేవరెట్ IPL టీమ్ ఏది? — నువ్వా నేనా! (Fan Voting)';

  it('names the team the member voted for and links www.gayatrione.com', () => {
    const text = voteShareText(title, '🧡 SRH (సన్‌రైజర్స్ హైదరాబాద్)');
    expect(text).toContain('*🧡 SRH (సన్‌రైజర్స్ హైదరాబాద్)* కి ఓటు వేశాను');
    expect(text).toContain('మీ ఫేవరెట్ IPL టీమ్ ఏది? — నువ్వా నేనా!');
    expect(text).not.toContain('(Fan Voting)');
    expect(text).toContain(SITE_LINK);
    expect(SITE_LINK).toBe('https://www.gayatrione.com');
  });

  it('before voting it invites friends without claiming a vote', () => {
    const text = voteShareText(title, null);
    expect(text).not.toContain('ఓటు వేశాను');
    expect(text).toContain('లైవ్ ఓటింగ్');
  });

  it('opens WhatsApp with the whole message encoded', () => {
    const url = whatsappShareUrl(voteShareText(title, 'RCB'));
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(url.slice('https://wa.me/?text='.length))).toContain('https://www.gayatrione.com');
  });

  it('prize label only while the admin switch is ON', () => {
    expect(categoryPrize({ key: 'a', label: 'A', prize_enabled: false, prize_text: '₹1,00,000' })).toBeNull();
    expect(categoryPrize({ key: 'a', label: 'A', prize_enabled: true, prize_text: '  ' })).toBeNull();
    expect(categoryPrize({ key: 'a', label: 'A', prize_enabled: true, prize_text: '₹50,000' })).toBe('₹50,000');
  });
});
