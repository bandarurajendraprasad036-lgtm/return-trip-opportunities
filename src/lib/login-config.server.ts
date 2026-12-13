import { LOGIN_CONFIG_KEY, parseLoginConfig, type LoginConfig } from '@/lib/login-config';

/** The admin's current login switches, read on the server so a switched-off method is refused there too. */
export async function currentLoginConfig(): Promise<LoginConfig> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data } = await supabaseAdmin.from('app_settings').select('value').eq('key', LOGIN_CONFIG_KEY).maybeSingle();
  return parseLoginConfig(data?.value);
}
