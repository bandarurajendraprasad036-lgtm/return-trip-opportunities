import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { AccountProfile } from '@/components/AccountProfile';
import { supabase } from '@/integrations/supabase/client';
import { requestBrowserPermission } from '@/lib/browser-notifications';

const program = vi.hoisted(() => ({ current: null as null | { member_kind: string; occupation: string; category: string; categories?: string[] } }));

vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  rpc: vi.fn(async () => ({ data: true, error: null })),
  from: vi.fn(() => ({ upsert: vi.fn(async () => ({ error: null })) })),
} }));
vi.mock('@/lib/session', () => ({ useMe: () => ({ data: { id: 'member', isAdmin: false, profile: { full_name: 'Ravi', location: 'Karimnagar', phone: '9876543210' } } }) }));
vi.mock('@/lib/use-account-program', () => ({ useAccountProgram: () => ({ data: program.current, isLoading: false }) }));
vi.mock('@/lib/profile-options', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/profile-options')>();
  return {
    ...actual,
    useProfileRoles: () => ({ data: actual.FALLBACK_ROLES, isPlaceholderData: false, isError: false }),
    useProfileCategories: () => ({ data: actual.FALLBACK_CATEGORIES }),
  };
});
vi.mock('@/lib/browser-notifications', () => ({
  browserPermission: vi.fn(() => 'default'),
  requestBrowserPermission: vi.fn(async () => 'granted'),
  rememberBellStatus: vi.fn(),
}));
vi.mock('@/lib/use-notifications-allowed', () => ({ useNotificationsAllowed: () => false }));
vi.mock('@/lib/firebase-push', () => ({ enablePush: vi.fn(async () => ({ status: 'registered', token: 't' })), deviceSound: () => 'bell', pushDeviceId: () => 'device' }));
vi.mock('@/lib/push-client', () => ({ registerPushDevice: vi.fn(async () => undefined) }));
vi.mock('@/lib/bell', () => ({ playTapBell: vi.fn() }));
vi.mock('@/lib/bell-activation', () => ({ markAccountBellActivated: vi.fn(async () => undefined) }));
vi.mock('@/components/BlockedNotificationsGuide', () => ({ BlockedNotificationsGuide: () => null }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock('@/components/AddCategoryBox', () => ({ useAddedCategories: () => ({ data: [] }) }));
vi.mock('sonner', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/MyPhoneVerification', () => ({ MyPhoneVerification: () => null }));
vi.mock('@/components/ProfilePhotoBox', () => ({ ProfilePhotoBox: () => null }));
vi.mock('@/components/PublicPlaceBox', () => ({ PublicPlaceBox: () => null }));
vi.mock('@/components/AadhaarBox', () => ({ AadhaarBox: () => null }));
vi.mock('@/components/PrivacyToggles', () => ({ PrivacyToggles: () => null }));
vi.mock('@/components/AdminChatButton', () => ({ AdminChatButton: () => null }));
vi.mock('@/components/AdminProfileEditor', () => ({ AdminProfileEditor: () => null }));
vi.mock('@/components/SavedVehicleRoutes', () => ({ SavedVehicleRoutes: () => null }));
vi.mock('@/components/MyDirectoryListings', () => ({ MyDirectoryListings: () => null }));
vi.mock('@/components/ProviderContacts', () => ({ ProviderContacts: () => null }));
vi.mock('@/components/SubscribeAfterProfile', () => ({ SubscribeAfterProfile: () => null }));
vi.mock('@/components/ProfileVehicleExtras', () => ({ ProfileVehicleExtras: () => null }));
vi.mock('@/components/IndiaPlaceInput', () => ({ IndiaPlaceInput: ({ id, value }: { id: string; value: string }) => <input id={id} value={value} readOnly /> }));

afterEach(() => {
  cleanup();
  vi.mocked(supabase.rpc).mockReset();
  vi.mocked(supabase.rpc).mockImplementation((async () => ({ data: true, error: null })) as never);
  vi.mocked(requestBrowserPermission).mockClear();
  vi.mocked(requestBrowserPermission).mockImplementation(async () => 'granted');
  vi.mocked(toast.info).mockClear();
  vi.mocked(toast.success).mockClear();
  program.current = null;
});

const profileCalls = () => vi.mocked(supabase.rpc).mock.calls.filter(([fn]) => fn === 'complete_account_profile');
const savedProfile = () => profileCalls().at(-1)?.[1];
const ringBell = () => fireEvent.click(screen.getByRole('button', { name: /గంట కొట్టి వివరాలు భద్రపరచండి/ }));
const tick = (label: RegExp) => fireEvent.click(screen.getByLabelText(label));

describe('simple 3-step profile', () => {
  it('a customer saves with no sub-category asked', async () => {
    render(<AccountProfile completionOnly />);
    tick(/వినియోగదారుడు \(Customer\)/);
    expect(screen.queryByLabelText(/Plumbing Works/)).toBeNull();
    ringBell();
    await waitFor(() => expect(savedProfile()).toMatchObject({ _kind: 'employer', _occupation: 'Customer', _category: 'Customer' }));
    expect(requestBrowserPermission).toHaveBeenCalled();
  });

  it('a provider ticks 2-3 works and Local Vehicle at once, main one first', async () => {
    render(<AccountProfile completionOnly />);
    tick(/Business\/Provider/);
    tick(/Plumbing Works/);
    tick(/Electrical Works/);
    tick(/లోకల్ వెహికల్ \(Local Vehicle\)/);
    ringBell();
    await waitFor(() => expect(savedProfile()).toMatchObject({
      _kind: 'service', _category: 'Plumber', _categories: ['Plumber', 'Electrician', 'Local Vehicle'],
    }));
  });

  it('saves nothing until "మీరు ఎవరు?" is ticked', async () => {
    render(<AccountProfile completionOnly />);
    ringBell();
    await waitFor(() => expect(toast.info).toHaveBeenCalled());
    expect(profileCalls()).toHaveLength(0);
    expect(requestBrowserPermission).not.toHaveBeenCalled();
  });

  it('a provider must tick at least one work', async () => {
    render(<AccountProfile completionOnly />);
    tick(/Business\/Provider/);
    ringBell();
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('మీరు చేసే పని కనీసం ఒకటి టిక్ చేయండి'));
    expect(profileCalls()).toHaveLength(0);
  });

  it('nothing is saved when Allow is refused', async () => {
    vi.mocked(requestBrowserPermission).mockImplementation(async () => 'denied');
    render(<AccountProfile completionOnly />);
    tick(/వినియోగదారుడు \(Customer\)/);
    ringBell();
    await waitFor(() => expect(requestBrowserPermission).toHaveBeenCalled());
    expect(profileCalls()).toHaveLength(0);
  });

  it('blank name and town still save (the saved Google name and town are kept)', async () => {
    render(<AccountProfile completionOnly />);
    fireEvent.change(document.getElementById('account-name')!, { target: { value: '' } });
    tick(/వినియోగదారుడు \(Customer\)/);
    ringBell();
    await waitFor(() => expect(savedProfile()).toMatchObject({ _name: 'Ravi', _location: 'Karimnagar' }));
  });

  it('a saved provider keeps their works ticked', async () => {
    program.current = { member_kind: 'service', occupation: 'Mason', category: 'Mason', categories: ['Mason', 'Welder'] };
    render(<AccountProfile completionOnly />);
    await waitFor(() => expect((screen.getByLabelText(/Welder/) as HTMLInputElement).checked).toBe(true));
    tick(/Plumbing Works/);
    ringBell();
    await waitFor(() => expect(savedProfile()).toMatchObject({ _category: 'Mason', _categories: ['Mason', 'Welder', 'Plumber'] }));
  });

  it('retries quietly when the network fails, then saves', async () => {
    vi.mocked(supabase.rpc)
      .mockImplementationOnce((async () => ({ data: null, error: { message: 'TypeError: Failed to fetch' } })) as never)
      .mockImplementationOnce((async () => { throw new TypeError('Failed to fetch'); }) as never);
    render(<AccountProfile completionOnly />);
    tick(/వినియోగదారుడు \(Customer\)/);
    ringBell();
    await waitFor(() => expect(toast.success).toHaveBeenCalled(), { timeout: 6000 });
    expect(profileCalls()).toHaveLength(3);
    expect(toast.info).not.toHaveBeenCalled();
  }, 10_000);
});
