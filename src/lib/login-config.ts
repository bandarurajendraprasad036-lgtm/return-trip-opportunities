export const LOGIN_CONFIG_KEY = 'login_config';

/**
 * Admin on/off switches for the login methods (app_settings `login_config`). Google and SMS default to on;
 * WhatsApp OTP defaults to off because it needs the WasenderAPI key on the server.
 */
export type LoginConfig = { enable_google_login: boolean; enable_otp_login: boolean; enable_whatsapp_otp_login: boolean };

export const DEFAULT_LOGIN_CONFIG: LoginConfig = { enable_google_login: true, enable_otp_login: true, enable_whatsapp_otp_login: false };

export function parseLoginConfig(value: string | null | undefined): LoginConfig {
  let raw: unknown = null;
  try { raw = JSON.parse(value ?? 'null'); } catch { raw = null; }
  const record = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const config = {
    enable_google_login: record['enable_google_login'] !== false,
    enable_otp_login: record['enable_otp_login'] !== false,
    enable_whatsapp_otp_login: record['enable_whatsapp_otp_login'] === true,
  };
  // Never leave members with no way in: with every method switched off, mobile login stays available.
  return config.enable_google_login || config.enable_otp_login || config.enable_whatsapp_otp_login ? config : { ...config, enable_otp_login: true };
}

export function anyLoginEnabled(config: LoginConfig) {
  return config.enable_google_login || config.enable_otp_login || config.enable_whatsapp_otp_login;
}
