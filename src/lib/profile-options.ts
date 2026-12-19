import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  ACCOUNT_ROLES, BUSINESS_CATEGORIES, LEGACY_SEEKER_ROLE, SERVICE_CATEGORIES, normalizeCategory, roleToStorage, storageToRole,
  type AccountRole, type CategoryOption,
} from '@/lib/account-roles';

export type RoleKind = 'service' | 'business' | 'owner' | 'employer' | 'seeker';
export type CategoryGroup = 'service' | 'business';
export type ProfileRole = { id?: string; value: string; te: string; en: string; kind: RoleKind; sort_order: number };
export type ProfileCategory = CategoryOption & { id?: string; group: CategoryGroup; sort_order: number };

export const MAX_PROFILE_CATEGORIES = 5;
export const PROFILE_ROLES_QUERY = ['profile-roles'] as const;
export const PROFILE_CATEGORIES_QUERY = ['profile-categories'] as const;

export const ROLE_KIND_LABELS: Record<RoleKind, string> = {
  service: 'పని / సర్వీస్ చేసేవారు · Service',
  business: 'వ్యాపారం · Business',
  owner: 'వాహనం (వాహనం, టన్నులు అడుగుతుంది) · Vehicle',
  employer: 'కస్టమర్ (సేవ కావాలి) · Customer',
  seeker: 'పని కావాలి · Job seeker',
};

const BUILTIN_KIND: Record<string, RoleKind> = { service: 'service', business: 'business', owner: 'owner', driver: 'owner', customer: 'employer', seeker: 'seeker' };

export const FALLBACK_ROLES: ProfileRole[] = ACCOUNT_ROLES.map((role, index) => ({ value: role.value, te: role.te, en: role.en, kind: BUILTIN_KIND[role.value] as RoleKind, sort_order: index * 10 }));
const fallbackCategories = (group: CategoryGroup, list: readonly CategoryOption[]): ProfileCategory[] =>
  list.map((item, index) => ({ ...item, group, sort_order: index * 10 }));
export const FALLBACK_CATEGORIES: Record<CategoryGroup, ProfileCategory[]> = {
  service: fallbackCategories('service', SERVICE_CATEGORIES),
  business: fallbackCategories('business', BUSINESS_CATEGORIES),
};

/** Roles the admin manages in Supabase `profile_roles`; the built-in list until that loads (or if it is empty). */
export function useProfileRoles() {
  return useQuery({
    queryKey: PROFILE_ROLES_QUERY,
    staleTime: 60_000,
    placeholderData: FALLBACK_ROLES,
    queryFn: async (): Promise<ProfileRole[]> => {
      const { data, error } = await supabase.from('profile_roles').select('id,value,name_te,name_en,kind,sort_order').order('sort_order').order('created_at');
      if (error) throw error;
      if (!data.length) return FALLBACK_ROLES;
      return data.map(row => ({ id: row.id, value: row.value, te: row.name_te, en: row.name_en, kind: row.kind as RoleKind, sort_order: row.sort_order }));
    },
  });
}

/** Categories the admin manages in Supabase `profile_categories`, split into the service and business lists. */
export function useProfileCategories() {
  return useQuery({
    queryKey: PROFILE_CATEGORIES_QUERY,
    staleTime: 60_000,
    placeholderData: FALLBACK_CATEGORIES,
    queryFn: async (): Promise<Record<CategoryGroup, ProfileCategory[]>> => {
      const { data, error } = await supabase.from('profile_categories').select('id,category_group,value,name_te,name_en,sort_order').order('sort_order').order('created_at');
      if (error) throw error;
      const grouped: Record<CategoryGroup, ProfileCategory[]> = { service: [], business: [] };
      for (const row of data) {
        const group = row.category_group as CategoryGroup;
        grouped[group]?.push({ id: row.id, group, value: row.value, te: row.name_te, en: row.name_en || row.name_te, sort_order: row.sort_order });
      }
      return {
        service: grouped.service.length ? grouped.service : FALLBACK_CATEGORIES.service,
        business: grouped.business.length ? grouped.business : FALLBACK_CATEGORIES.business,
      };
    },
  });
}

export function roleKind(value: string, roles: readonly ProfileRole[]): RoleKind {
  return roles.find(role => role.value === value)?.kind ?? BUILTIN_KIND[value] ?? 'service';
}

export const categoryGroupFor = (kind: RoleKind): CategoryGroup => (kind === 'business' ? 'business' : 'service');

/** Database fields for a role: built-in roles keep their old spelling; admin-added roles store their own name as occupation. */
export function roleStorage(value: string, roles: readonly ProfileRole[], category: string, legacyOccupation: string) {
  if (value in BUILTIN_KIND) return roleToStorage(value as AccountRole, category, legacyOccupation);
  const role = roles.find(item => item.value === value);
  if (!role) return roleToStorage('service', category, legacyOccupation);
  return { kind: role.kind, occupation: (role.en || role.te).trim() };
}

/** Which dropdown role a saved profile belongs to. */
export function roleFromStorage(kind: string | null | undefined, occupation: string | null | undefined, roles: readonly ProfileRole[]): string {
  const key = normalizeCategory(occupation ?? '');
  const custom = roles.find(role => !(role.value in BUILTIN_KIND) && role.kind === kind && key && normalizeCategory(role.en || role.te) === key);
  if (custom) return custom.value;
  const builtin = storageToRole(kind, occupation);
  if (builtin === 'driver' || builtin === 'seeker' || roles.some(role => role.value === builtin)) return builtin;
  return roles.find(role => role.kind === kind)?.value ?? builtin;
}

export function roleLabel(value: string, roles: readonly ProfileRole[]) {
  if (value === 'seeker') return LEGACY_SEEKER_ROLE.te;
  if (value === 'driver') return 'డ్రైవర్';
  return roles.find(role => role.value === value)?.te ?? value;
}
