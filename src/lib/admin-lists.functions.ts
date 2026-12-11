import { createServerFn } from '@tanstack/react-start';
import { ADMIN_LISTS_KEY, parseAdminLists, type AdminLists } from '@/lib/admin-lists-schema';

/** Public, validated read of the admin-edited lists; app_settings itself is admin-only. */
export const getAdminLists = createServerFn({ method: 'GET' }).handler(async (): Promise<AdminLists> => {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin.from('app_settings').select('value').eq('key', ADMIN_LISTS_KEY).maybeSingle();
  if (error || !data?.value) return {};
  return parseAdminLists(data.value);
});
