import { createServerFn } from '@tanstack/react-start';
import { parseTextOverrides, TEXT_OVERRIDES_KEY, type TextOverrides } from '@/lib/text-overrides-schema';

/**
 * Public read of the admin's text edits. app_settings only lets admins read new keys,
 * so this trusted server read returns just this one validated value to every visitor.
 */
export const getTextOverrides = createServerFn({ method: 'GET' }).handler(async (): Promise<TextOverrides> => {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin.from('app_settings').select('value').eq('key', TEXT_OVERRIDES_KEY).maybeSingle();
  if (error || !data?.value) return {};
  return parseTextOverrides(data.value);
});
