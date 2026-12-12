// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ me: null as null | { id: string; profile: { referral_code: string } }, verified: true, voted: true }));
vi.mock('@/components/ReferralCodePicker', () => ({ ReferralCodePicker: () => null }));
vi.mock('@/components/PhoneOtp', () => ({ PhoneOtp: () => <div data-testid="phone-otp" /> }));
vi.mock('@/components/MyPhoneVerification', () => ({ MyPhoneVerification: () => <div data-testid="verify-phone" />, useMyMobileVerified: () => ({ data: state.verified }) }));
vi.mock('@/components/FreeOffers', () => ({ FoundingOfferBanner: () => null }));
vi.mock('@/lib/session', () => ({ useMe: () => ({ data: state.me, isPending: false, isError: false, refetch: vi.fn() }) }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }), useQuery: () => ({ data: state.voted }) }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: () => vi.fn() }));
vi.mock('@/lib/firebase-push', () => ({ enablePush: async () => ({ status: 'unsupported' }), pushDeviceId: vi.fn(), deviceSound: vi.fn() }));
vi.mock('@/lib/push-client', () => ({ registerPushDevice: vi.fn() }));
vi.mock('@/lib/bell-activation', () => ({ markAccountBellActivated: vi.fn(async () => {}) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({ upsert: async () => ({ error: null }) }), rpc: vi.fn(async () => ({ data: null, error: null })), auth: { getSession: async () => ({ data: { session: null } }) } } }));
vi.mock('@/lib/share-referral', () => ({ shareReferralWithImage: vi.fn() }));
import { BellJoin } from '@/components/BellJoin';
beforeEach(() => { state.me = null; state.verified = true; state.voted = true; localStorage.clear(); window.history.replaceState(null, '', '/'); window.matchMedia = vi.fn().mockReturnValue({ matches: false }); });
afterEach(cleanup);
const ring = () => fireEvent.click(screen.getByRole('button', { name: /Ring the bell/ }));

describe('home bell: mobile + OTP, then vote', () => {
  it('shows the vote instruction directly under the main heading', () => {
    render(<BellJoin />);
    const heading = screen.getByText('ఏది కావాలన్నా గంట కొట్టు');
    expect(heading.nextElementSibling?.textContent).toBe('మీరు ఓటు వేయాలన్నా ముందు గంట కొట్టండి — ఆ తర్వాత మీ మొబైల్ నంబర్ & OTP తో ఎంటర్ అయి ఓటు వేయండి.');
  });
  it('a signed-out visitor gets only the mobile number + SMS OTP login', () => {
    render(<BellJoin />); ring();
    expect(screen.getByText('గంట కొట్టడానికి మరియు ఓటు వేయడానికి మీ మొబైల్ నంబర్ నమోదు చేసి SMS OTP ద్వారా లాగిన్ అవ్వండి.')).toBeTruthy();
    expect(screen.getByTestId('phone-otp')).toBeTruthy();
    expect(screen.queryByText(/Gmail|Google/)).toBeNull();
  });
  it('a signed-in member without a verified mobile must verify it first', () => {
    state.me = { id: 'owner', profile: { referral_code: 'OWN123' } }; state.verified = false;
    render(<BellJoin />); ring();
    expect(screen.getByTestId('verify-phone')).toBeTruthy();
    expect(screen.queryByText('OWN123')).toBeNull();
  });
  it('a verified member who has not voted is taken to vote', async () => {
    state.me = { id: 'owner', profile: { referral_code: 'OWN123' } }; state.voted = false;
    render(<BellJoin />); ring();
    await waitFor(() => expect(window.location.hash).toBe('#awards'));
  });
  it('a verified member who already voted sees their own referral code each time', async () => {
    state.me = { id: 'owner', profile: { referral_code: 'OWN123' } };
    render(<BellJoin />);
    for (let i = 0; i < 2; i++) {
      ring();
      await waitFor(() => expect(screen.getByText('OWN123')).toBeTruthy());
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    }
  });
  it('resumes the referral view after returning to #bell-referral', () => {
    window.history.replaceState(null, '', '/#bell-referral'); state.me = { id: 'owner', profile: { referral_code: 'OWN123' } };
    render(<BellJoin />);
    expect(screen.getByText('OWN123')).toBeTruthy(); expect(window.location.hash).toBe('');
  });
});
