// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ me: null as null | { id: string; profile: { referral_code: string } }, mobile: null as string | null, rpc: vi.fn() }));
vi.mock('@/lib/use-public-settings', () => ({ useCompetitionEnabled: () => true, useLoginConfig: () => ({ enable_google_login: true, enable_otp_login: true, enable_whatsapp_otp_login: true }), useBulkContactsEnabled: () => false, usePublicSettings: () => ({ data: undefined }), PUBLIC_SETTINGS_QUERY: ['public-settings'] }));
vi.mock('@/components/ReferralCodePicker', () => ({ ReferralCodePicker: () => null }));
vi.mock('@/components/LoginChoices', () => ({ LoginChoices: () => <div data-testid="phone-otp" /> }));
vi.mock('@/components/CompetitionBoxes', () => ({ CompetitionBoxes: () => <div data-testid="competition-boxes" /> }));
vi.mock('@/components/FreeOffers', () => ({ FoundingOfferBanner: () => null }));
vi.mock('@/lib/session', () => ({ useMe: () => ({ data: state.me, isPending: false, isError: false, refetch: vi.fn() }) }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }), useQuery: () => ({ data: undefined }) }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: () => vi.fn() }));
vi.mock('@/lib/firebase-push', () => ({ enablePush: async () => ({ status: 'unsupported' }), pushDeviceId: vi.fn(), deviceSound: vi.fn() }));
vi.mock('@/lib/push-client', () => ({ registerPushDevice: vi.fn() }));
vi.mock('@/lib/bell-activation', () => ({ markAccountBellActivated: vi.fn(async () => {}) }));
vi.mock('@/lib/bell-request', () => ({ isProfileRequired: () => true, retryBell: (action: () => Promise<unknown>) => action(), bellErrorMessage: () => 'గంట పనిచేయలేదు' }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({ upsert: async () => ({ error: null }) }), rpc: state.rpc, auth: { getSession: async () => ({ data: { session: null } }) } } }));
vi.mock('@/lib/share-referral', () => ({ shareReferralWithImage: vi.fn() }));
import { BellJoin } from '@/components/BellJoin';
import { BELL_VOTE_NOTICE } from '@/lib/competition-boxes';
beforeEach(() => {
  state.me = null; state.mobile = null; localStorage.clear(); window.history.replaceState(null, '', '/'); window.matchMedia = vi.fn().mockReturnValue({ matches: false });
  state.rpc.mockReset();
  state.rpc.mockImplementation(async (name: string, args?: { _mobile?: string }) => {
    if (name === 'record_my_bell') { if (args?._mobile) state.mobile = args._mobile; return { data: { mobile: state.mobile, verified: false }, error: null }; }
    return { data: null, error: null };
  });
});
afterEach(cleanup);
const ring = () => fireEvent.click(screen.getByRole('button', { name: /Ring the bell/ }));
const member = () => { state.me = { id: 'owner', profile: { referral_code: 'OWN123' } }; };

describe('home bell: ring, mobile, then vote', () => {
  it('shows "ring + give your mobile or the vote does not count" directly under the main heading', () => {
    render(<BellJoin />);
    const heading = screen.getByText('ఏది కావాలన్నా నన్ను అడుగు');
    expect(heading.nextElementSibling?.textContent).toBe(BELL_VOTE_NOTICE);
  });
  it('a signed-out visitor sees the notice and the Google + WhatsApp OTP login', () => {
    render(<BellJoin />); ring();
    expect(screen.getByRole('status').textContent).toBe(BELL_VOTE_NOTICE);
    expect(screen.getByText('గంట కొట్టడానికి మరియు ఓటు వేయడానికి Google తో లేదా మొబైల్ నంబర్ + WhatsApp OTP తో లాగిన్ అవ్వండి.')).toBeTruthy();
    expect(screen.getByTestId('phone-otp')).toBeTruthy();
  });
  it('a signed-in member without a mobile types it once; the ring is saved and voting opens without an OTP', async () => {
    member();
    render(<BellJoin />); ring();
    const input = await screen.findByLabelText('మొబైల్ నంబర్');
    expect(state.rpc).toHaveBeenCalledWith('record_my_bell', {});
    fireEvent.change(input, { target: { value: '98765 43210' } });
    fireEvent.click(screen.getByRole('button', { name: 'నంబర్ సేవ్ చేసి ఓటు వేయండి' }));
    await waitFor(() => expect(screen.getByTestId('competition-boxes')).toBeTruthy());
    expect(state.rpc).toHaveBeenCalledWith('record_my_bell', { _mobile: '9876543210' });
    expect(state.rpc).toHaveBeenCalledWith('ring_my_main_bell');
  });
  it('a member with a saved mobile goes straight to the voting popup', async () => {
    member(); state.mobile = '9876543210';
    render(<BellJoin />); ring();
    await waitFor(() => expect(screen.getByTestId('competition-boxes')).toBeTruthy());
    expect(screen.queryByLabelText('మొబైల్ నంబర్')).toBeNull();
    expect(screen.getByText('తర్వాత ఓటు వేస్తాను · Vote Later')).toBeTruthy();
    fireEvent.click(screen.getByText('అవార్డుల కేటగిరీల్లో ఓటు వేయండి'));
    expect(window.location.hash).toBe('#awards');
    expect(screen.queryByText('OWN123')).toBeNull();
  });
  it('clears an old #bell-referral link without opening the referral view', () => {
    window.history.replaceState(null, '', '/#bell-referral'); member();
    render(<BellJoin />);
    expect(screen.queryByText('OWN123')).toBeNull(); expect(window.location.hash).toBe('');
  });
});
