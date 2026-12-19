import { describe, expect, it } from 'vitest';
import { FALLBACK_CONTACT_CATEGORIES, newContactCategoryKey, shownContactCategory } from '@/lib/contact-categories';

describe('contact category list', () => {
  it('starts from the 7 built-in categories with their number type', () => {
    expect(FALLBACK_CONTACT_CATEGORIES).toHaveLength(7);
    expect(FALLBACK_CONTACT_CATEGORIES.find(row => row.key === 'service_providers')).toMatchObject({ te: 'సర్వీస్ ప్రొవైడర్లు', kind: 'service', builtin: true });
    expect(FALLBACK_CONTACT_CATEGORIES.find(row => row.key === 'lorry_owners')?.kind).toBe('vehicle');
  });

  it('uses what the dropdown shows when the chosen category was hidden or deleted', () => {
    const visible = FALLBACK_CONTACT_CATEGORIES.filter(row => row.key !== 'service_providers');
    expect(shownContactCategory('service_providers', visible)).toBe('vehicle_drivers');
    expect(shownContactCategory('businesses', visible)).toBe('businesses');
  });

  it('makes keys the database accepts', () => {
    expect(newContactCategoryKey('Tailors & Shops')).toMatch(/^tailors_shops_[a-z0-9]{1,5}$/);
    expect(newContactCategoryKey('టైలర్లు')).toMatch(/^cat_[a-z0-9]{1,5}$/);
  });
});
