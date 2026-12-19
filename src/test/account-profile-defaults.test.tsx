import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { AccountProfile } from '@/components/AccountProfile';
import { supabase } from '@/integrations/supabase/client';

const program = vi.hoisted(() => ({ current: null as null | { member_kind: string; occupation: string; category: string; categories?: string[] } }));
const extraRoles = vi.hoisted(() => ({ current: [] as { value: string; te: string; en: string; kind: string; sort_order: number }[] }));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn(async () => ({ data: true, error: null })) } }));
vi.mock('@/lib/session', () => ({ useMe: () => ({ data: { id: 'member', isAdmin: false, profile: { full_name: 'Ravi', location: 'Karimnagar', phone: '9876543210' } } }) }));
vi.mock('@/lib/use-account-program', () => ({ useAccountProgram: () => ({ data: program.current, isLoading: false }) }));
vi.mock('@/lib/profile-options', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/profile-options')>();
  return {
    ...actual,
    useProfileRoles: () => ({ data: [...actual.FALLBACK_ROLES, ...extraRoles.current], isPlaceholderData: false, isError: false }),
    useProfileCategories: () => ({ data: actual.FALLBACK_CATEGORIES }),
  };
});
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock('@/components/AddCategoryBox', () => ({ useAddedCategories: () => ({ data: [] }) }));
vi.mock('sonner', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/MyPhoneVerification', () => ({ MyPhoneVerification: () => null }));
vi.mock('@/components/ProfilePhotoBox', () => ({ ProfilePhotoBox: () => null }));
vi.mock('@/components/AadhaarBox', () => ({ AadhaarBox: () => null }));
vi.mock('@/components/PrivacyToggles', () => ({ PrivacyToggles: () => null }));
vi.mock('@/components/AdminChatButton', () => ({ AdminChatButton: () => null }));
vi.mock('@/components/AdminProfileEditor', () => ({ AdminProfileEditor: () => null }));
vi.mock('@/components/SavedVehicleRoutes', () => ({ SavedVehicleRoutes: () => null }));
vi.mock('@/components/MyDirectoryListings', () => ({ MyDirectoryListings: () => null }));
vi.mock('@/components/ProviderContacts', () => ({ ProviderContacts: () => null }));
vi.mock('@/components/SubscribeAfterProfile', () => ({ SubscribeAfterProfile: () => null }));
vi.mock('@/components/IndiaPlaceInput', () => ({ IndiaPlaceInput: ({ id, value }: { id: string; value: string }) => <input id={id} value={value} readOnly /> }));

afterEach(() => {
  cleanup();
  vi.mocked(supabase.rpc).mockReset();
  vi.mocked(supabase.rpc).mockImplementation((async () => ({ data: true, error: null })) as never);
  vi.mocked(toast.info).mockClear();
  vi.mocked(toast.success).mockClear();
  program.current = null;
  extraRoles.current = [];
});

const profileCalls = () => vi.mocked(supabase.rpc).mock.calls.filter(([fn]) => fn === 'complete_account_profile');
const savedProfile = () => profileCalls().at(-1)?.[1];
const save = () => fireEvent.click(screen.getByRole('button', { name: /వివరాలు భద్రపరచండి/ }));
const select = (id: string) => document.getElementById(id) as HTMLSelectElement;

describe('profile Save', () => {
  it('saves Customer + Mason shown in the dropdowns without the user touching them', async () => {
    render(<AccountProfile completionOnly />);
    // Browser fill / restore: the shown value changes without React's change event.
    select('account-kind').value = 'customer';
    select('account-category').value = 'Mason';
    save();
    await waitFor(() => expect(savedProfile()).toMatchObject({ _kind: 'employer', _occupation: 'Customer', _category: 'Mason', _categories: ['Mason'] }));
  });

  it('shows and saves a loaded category spelled differently from the option', async () => {
    program.current = { member_kind: 'employer', occupation: 'Customer', category: 'mason' };
    render(<AccountProfile completionOnly />);
    await waitFor(() => expect(select('account-category').value).toBe('Mason'));
    expect(select('account-kind').value).toBe('customer');
    save();
    await waitFor(() => expect(savedProfile()).toMatchObject({ _kind: 'employer', _category: 'Mason' }));
  });

  it('saves several categories together, main one first', async () => {
    program.current = { member_kind: 'service', occupation: 'Mason', category: 'Mason', categories: ['Mason', 'Welder'] };
    render(<AccountProfile completionOnly />);
    await waitFor(() => expect(screen.getByRole('button', { name: /వెల్డర్.*తీసేయండి/ })).toBeTruthy());
    fireEvent.change(select('account-extra-category'), { target: { value: 'Plumber' } });
    save();
    await waitFor(() => expect(savedProfile()).toMatchObject({ _category: 'Mason', _categories: ['Mason', 'Welder', 'Plumber'] }));
  });

  it('saves an admin-added role with its own kind and name', async () => {
    extraRoles.current = [{ value: 'r-farmer', te: 'రైతు', en: 'Farmer', kind: 'employer', sort_order: 90 }];
    render(<AccountProfile completionOnly />);
    fireEvent.change(select('account-kind'), { target: { value: 'r-farmer' } });
    fireEvent.change(select('account-category'), { target: { value: 'Plumber' } });
    save();
    await waitFor(() => expect(savedProfile()).toMatchObject({ _kind: 'employer', _occupation: 'Farmer', _category: 'Plumber' }));
  });

  it('retries quietly when the network fails, then saves', async () => {
    vi.mocked(supabase.rpc)
      .mockImplementationOnce((async () => ({ data: null, error: { message: 'TypeError: Failed to fetch' } })) as never)
      .mockImplementationOnce((async () => { throw new TypeError('Failed to fetch'); }) as never);
    render(<AccountProfile completionOnly />);
    select('account-category').value = 'Mason';
    save();
    await waitFor(() => expect(toast.success).toHaveBeenCalled(), { timeout: 6000 });
    expect(profileCalls()).toHaveLength(3);
    expect(toast.info).not.toHaveBeenCalled();
  }, 10_000);
});
