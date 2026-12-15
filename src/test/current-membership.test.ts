import { describe, expect, it } from 'vitest';
import { MEMBERSHIP_AMOUNT, MEMBERSHIP_MONTHS, ALERT_DELAY_DAYS, EXTRA_POST_AMOUNT, DISCOUNT_AMOUNT, FREE_POSTS, subscriptionPostLimit, validProviderContacts, competitionDisplayOpen, publicationRemaining } from '@/lib/current-membership';
describe('November twelve confirmed rules', () => {
  it('charges the full 100', () => expect(MEMBERSHIP_AMOUNT).toBe(100));
  it('lasts three approval anchored calendar months', () => expect(MEMBERSHIP_MONTHS).toBe(3));
  it('does not delay confirmed bell eligibility', () => expect(ALERT_DELAY_DAYS).toBe(0));
  it('does not advertise the retired 49 price', () => expect(EXTRA_POST_AMOUNT).toBe(100));
  it('has no discounted 80 subscription', () => expect(DISCOUNT_AMOUNT).toBe(100));
  it('allows only one unpaid post', () => expect(FREE_POSTS).toBe(1));
  it('allows paid normal users five monthly posts', () => expect(subscriptionPostLimit(true, 'seeker')).toBe(5));
  it('allows paid traders five monthly posts', () => expect(subscriptionPostLimit(true, 'business')).toBe(5));
  it('allows paid vehicle owners ten monthly posts', () => expect(subscriptionPostLimit(true, 'owner')).toBe(10));
  const contacts = Array.from({ length: 20 }, (_, i) => ({ town: 'Town', service: 'Plumber', mobile: String(9000000000 + i), consent: true }));
  it('requires at least twenty distinct contacts, with no permission checkbox', () => { expect(validProviderContacts(contacts)).toBe(true); expect(validProviderContacts(contacts.slice(1))).toBe(false); expect(validProviderContacts(contacts.map((r, i) => i === 0 ? { ...r, consent: false } : r))).toBe(true); expect(validProviderContacts(contacts.map(r => ({ ...r, mobile: '9000000000' })))).toBe(false); });
  it('starts next Sunday rather than this Sunday', () => { expect(competitionDisplayOpen(Date.parse('2026-11-15T23:00:00+05:30'))).toBe(false); expect(competitionDisplayOpen(Date.parse('2026-11-22T22:59:59+05:30'))).toBe(false); expect(competitionDisplayOpen(Date.parse('2026-11-22T23:00:00+05:30'))).toBe(true); });
  it('counts the five-hour delay down to zero', () => { expect(publicationRemaining('2026-11-12T05:00:00Z', Date.parse('2026-11-12T00:00:00Z'))).toBe(18000); expect(publicationRemaining('2026-11-12T05:00:00Z', Date.parse('2026-11-12T05:00:00Z'))).toBe(0); });
});
