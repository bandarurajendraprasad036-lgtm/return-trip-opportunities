import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AccountProfile } from '@/components/AccountProfile';
import { supabase } from '@/integrations/supabase/client';

const program = vi.hoisted(() => ({ current: null as null | { member_kind: string; occupation: string; category: string } }));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn(async () => ({ data: true, error: null })) } }));
vi.mock('@/lib/session', () => ({ useMe: () => ({ data: { id: 'member', isAdmin: false, profile: { full_name: 'Ravi', location: 'Karimnagar', phone: '9876543210' } } }) }));
vi.mock('@/lib/use-account-program', () => ({ useAccountProgram: () => ({ data: program.current, isLoading: false }) }));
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

afterEach(() => { cleanup(); vi.mocked(supabase.rpc).mockClear(); program.current = null; });

const savedProfile = () => vi.mocked(supabase.rpc).mock.calls.find(([fn]) => fn === 'complete_account_profile')?.[1];

describe('profile Save uses the dropdowns as shown', () => {
  it('saves Customer + Mason shown in the dropdowns without the user touching them', async () => {
    render(<AccountProfile completionOnly />);
    const role = screen.getByLabelText(/What Do You Do/) as HTMLSelectElement;
    // Browser fill / restore: the shown value changes without React's change event.
    role.value = 'customer';
    const category = document.getElementById('account-category') as HTMLSelectElement;
    category.value = 'Mason';
    expect(category.value).toBe('Mason');
    fireEvent.click(screen.getByRole('button', { name: /వివరాలు భద్రపరచండి/ }));
    await waitFor(() => expect(savedProfile()).toMatchObject({ _kind: 'employer', _occupation: 'Customer', _category: 'Mason' }));
  });

  it('shows and saves a loaded category spelled differently from the option', async () => {
    program.current = { member_kind: 'employer', occupation: 'Customer', category: 'mason' };
    render(<AccountProfile completionOnly />);
    await waitFor(() => expect((document.getElementById('account-category') as HTMLSelectElement).value).toBe('Mason'));
    expect((screen.getByLabelText(/What Do You Do/) as HTMLSelectElement).value).toBe('customer');
    fireEvent.click(screen.getByRole('button', { name: /వివరాలు భద్రపరచండి/ }));
    await waitFor(() => expect(savedProfile()).toMatchObject({ _kind: 'employer', _category: 'Mason' }));
  });
});
