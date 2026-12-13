import { describe, expect, it } from 'vitest';
import { builtinSubs, categoryBellValue, categoryLabel, mainCategories, type AppCategory } from '@/lib/app-categories';

const row = (over: Partial<AppCategory>): AppCategory => ({ id: 'x', parent_id: null, kind: 'cars', builtin_key: null, name_te: '', name_en: '', icon: '', sort_order: 0, visible: true, ...over });
const rows: AppCategory[] = [
  row({ id: 'cars', builtin_key: 'cars', name_te: 'స్థానిక కార్ల సమాచారం', name_en: 'Local Cars' }),
  row({ id: 'c4', parent_id: 'cars', name_te: '4+1 డ్రైవర్', name_en: '4+1 Driver' }),
  row({ id: 'c6', parent_id: 'cars', name_te: '6+1 డ్రైవర్', name_en: '6+1 Driver', visible: false }),
  row({ id: 'svc', builtin_key: 'service-providers', kind: 'service', name_te: 'సర్వీస్ ప్రొవైడర్లు', visible: false }),
  row({ id: 'plumber', parent_id: 'svc', kind: 'service', name_te: 'ప్లంబర్', name_en: 'Plumber' }),
];

describe('admin-managed categories', () => {
  it('shows only visible sub-categories of a visible built-in main category', () => {
    expect(builtinSubs(rows, 'cars').map(categoryLabel)).toEqual(['4+1 డ్రైవర్ · 4+1 Driver']);
  });
  it('hides every sub-category when the admin hides the main category', () => {
    expect(builtinSubs(rows, 'service-providers')).toEqual([]);
  });
  it('rings services with their English key so existing provider matches keep working', () => {
    expect(categoryBellValue(rows[4]!)).toBe('plumber');
    expect(categoryBellValue(rows[1]!)).toBe('4+1 డ్రైవర్ · 4+1 Driver');
  });
  it('lists main categories separately from sub-categories', () => {
    expect(mainCategories(rows).map(item => item.id)).toEqual(['cars', 'svc']);
  });
});
