export const LOGIN_CONFIG_KEY = 'login_config';

/**
 * Admin on/off switches for the login methods (app_settings `login_config`). All default to on.
 * `enable_whatsapp_member_login` is the home page's one-tap "Hi GayatriOne Member_XXXXXX" button, separate from the
 * 6-digit WhatsApp code login.
 */
export type LoginConfig = { enable_google_login: boolean; enable_otp_login: boolean; enable_whatsapp_otp_login: boolean; enable_whatsapp_member_login: boolean };

export const DEFAULT_LOGIN_CONFIG: LoginConfig = { enable_google_login: true, enable_otp_login: true, enable_whatsapp_otp_login: true, enable_whatsapp_member_login: true };

export function parseLoginConfig(value: string | null | undefined): LoginConfig {
  let raw: unknown = null;
  try { raw = JSON.parse(value ?? 'null'); } catch { raw = null; }
  const record = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const config = {
    enable_google_login: record['enable_google_login'] !== false,
    enable_otp_login: record['enable_otp_login'] !== false,
    enable_whatsapp_otp_login: record['enable_whatsapp_otp_login'] !== false,
    enable_whatsapp_member_login: record['enable_whatsapp_member_login'] !== false,
  };
  // Firebase SMS (enable_otp_login) is the last fallback after WhatsApp and Google.
  // Never leave members with no way in: with Google and both WhatsApp logins off, the WhatsApp code login stays available.
  return anyLoginEnabled(config) ? config : { ...config, enable_whatsapp_otp_login: true };
}

export function anyLoginEnabled(config: LoginConfig) {
  return config.enable_google_login || config.enable_whatsapp_otp_login || config.enable_whatsapp_member_login;
}
