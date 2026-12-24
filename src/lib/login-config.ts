export const LOGIN_CONFIG_KEY = 'login_config';

/** Admin on/off switches for the login methods (app_settings `login_config`). All default to on. */
export type LoginConfig = { enable_google_login: boolean; enable_otp_login: boolean; enable_whatsapp_otp_login: boolean };

export const DEFAULT_LOGIN_CONFIG: LoginConfig = { enable_google_login: true, enable_otp_login: true, enable_whatsapp_otp_login: true };

export function parseLoginConfig(value: string | null | undefined): LoginConfig {
  let raw: unknown = null;
  try { raw = JSON.parse(value ?? 'null'); } catch { raw = null; }
  const record = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const config = {
    enable_google_login: record['enable_google_login'] !== false,
    enable_otp_login: record['enable_otp_login'] !== false,
    enable_whatsapp_otp_login: record['enable_whatsapp_otp_login'] !== false,
  };
  // Firebase SMS (enable_otp_login) is the last fallback after WhatsApp and Google.
  // Never leave members with no way in: with Google and WhatsApp both off, WhatsApp login stays available.
  return config.enable_google_login || config.enable_whatsapp_otp_login ? config : { ...config, enable_whatsapp_otp_login: true };
}

export function anyLoginEnabled(config: LoginConfig) {
  return config.enable_google_login || config.enable_whatsapp_otp_login;
}
