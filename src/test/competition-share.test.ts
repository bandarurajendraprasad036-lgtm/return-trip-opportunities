// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SHARE_TEXT, promoSchema, DEFAULT_PROMO, promoShareText, sharePosterWithText, whatsappTextUrl } from '@/lib/competition-promo';
import { categoryPrize } from '@/lib/use-award-categories';
import { matchesContact } from '@/components/AdminMemberContacts';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('competition WhatsApp share', () => {
  it('default message is the exact requested text with the site link', () => {
    expect(DEFAULT_SHARE_TEXT.startsWith('🗳️ "🏏 మీ ఫేవరెట్ IPL టీమ్ ఏది? — నువ్వా నేనా!" — లైవ్ ఓటింగ్ జరుగుతోంది! 🔥')).toBe(true);
    expect(DEFAULT_SHARE_TEXT).toContain('9032436036');
    expect(DEFAULT_SHARE_TEXT).toContain('Return Connect!)');
    expect(DEFAULT_SHARE_TEXT.endsWith('👉\nhttps://www.gayatrione.com')).toBe(true);
    expect(promoSchema.safeParse(DEFAULT_PROMO).success).toBe(true);
  });

  it('uses the admin text, leads with the member vote, and falls back to the default when the text is deleted', () => {
    expect(promoShareText('కొత్త మెసేజ్')).toBe('కొత్త మెసేజ్');
    expect(promoShareText('కొత్త మెసేజ్', 'SRH')).toBe('✅ నేను *SRH* కి ఓటు వేశాను!\n\nకొత్త మెసేజ్');
    expect(promoShareText('   ')).toBe(DEFAULT_SHARE_TEXT);
  });

  it('shares the poster file + text where the phone supports it', async () => {
    const share = vi.fn(async () => {});
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Blob(['jpg'], { type: 'image/jpeg' }))));
    Object.assign(navigator, { share, canShare: () => true });
    expect(await sharePosterWithText('msg', '/images/ipl-fan-voting-poster.jpg')).toBe('shared');
    const [payload] = share.mock.calls[0] as unknown as [{ files: File[]; text: string }];
    expect(payload.text).toBe('msg');
    expect(payload.files[0]?.type).toBe('image/jpeg');
  });

  it('falls back to WhatsApp with the text when files cannot be shared', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    Object.assign(navigator, { share: undefined, canShare: undefined });
    expect(await sharePosterWithText('msg', '/images/ipl-fan-voting-poster.jpg')).toBe('whatsapp');
    expect(open).toHaveBeenCalledWith(whatsappTextUrl('msg'), '_blank', 'noopener,noreferrer');
  });

  it('prize label only while the admin switch is ON', () => {
    expect(categoryPrize({ key: 'a', label: 'A', prize_enabled: false, prize_text: '₹1,00,000' })).toBeNull();
    expect(categoryPrize({ key: 'a', label: 'A', prize_enabled: true, prize_text: '₹50,000' })).toBe('₹50,000');
  });
});

describe('member contacts filter', () => {
  const row = { full_name: 'Ravi Kumar', email: 'Ravi.K@gmail.com', phone: '+91 98765 43210' };
  it('is case-insensitive over name and Gmail, every word must match', () => {
    expect(matchesContact('RAVI', row)).toBe(true);
    expect(matchesContact('ravi.k@GMAIL', row)).toBe(true);
    expect(matchesContact('ravi suresh', row)).toBe(false);
  });
  it('matches any part of the mobile, ignoring +91, spaces and dashes', () => {
    expect(matchesContact('98765', row)).toBe(true);
    expect(matchesContact('5 432', row)).toBe(true);
    expect(matchesContact('+91 98765-43210', row)).toBe(true);
    expect(matchesContact('11111', row)).toBe(false);
  });
});
