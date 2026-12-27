import { supabase } from '@/integrations/supabase/client';

export const WHATSAPP_CHUNK_SIZE = 5;
/** Must match MAX_ADMIN_MESSAGE in api/send-whatsapp.ts. */
export const WHATSAPP_MAX_MESSAGE = 1000;

type WhatsAppPayload =
  | { type: 'welcome' }
  | { type: 'provider_contacts'; batchId: string; offset?: number }
  | { type: 'admin'; phones: string[]; message: string }
  | { type: 'admin_welcome'; phones: string[] };

type WhatsAppResponse = { success?: boolean; nextOffset?: number | null; results?: { phone: string; ok: boolean }[]; error?: string };

async function postWhatsApp(payload: WhatsAppPayload): Promise<WhatsAppResponse | null> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return null;
    const response = await fetch('/api/send-whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    const body = (await response.json().catch(() => null)) as WhatsAppResponse | null;
    if (!response.ok) console.warn('[whatsapp] send failed', response.status, body?.error);
    return response.ok ? body : null;
  } catch (error) {
    console.warn('[whatsapp] send failed', error instanceof Error ? error.message : error);
    return null;
  }
}

/** Welcome message to the signed-in user's own mobile. The server only sends it for newly created accounts. */
export function sendWelcomeWhatsApp() {
  void postWhatsApp({ type: 'welcome' });
}

/** Admin added numbers: the A-to-Z guide goes to each once (the server skips repeats and opted-out numbers), in the background. */
export function sendWelcomeGuideWhatsApp(phones: string[]) {
  const unique = [...new Set(phones)];
  void (async () => {
    for (let i = 0; i < unique.length; i += WHATSAPP_CHUNK_SIZE) {
      await postWhatsApp({ type: 'admin_welcome', phones: unique.slice(i, i + WHATSAPP_CHUNK_SIZE) });
    }
  })();
}

/** Notifies the numbers saved in the caller's own provider-contact batch, a few at a time, in the background. */
export function sendProviderContactsWhatsApp(batchId: string) {
  void (async () => {
    let offset: number | null | undefined = 0;
    while (typeof offset === 'number') {
      const result = await postWhatsApp({ type: 'provider_contacts', batchId, offset });
      offset = result?.nextOffset;
    }
  })();
}

export type AuthkeySettings = {
  hasApiKey: boolean; apiKeyFromEnv: boolean; apiKeyHint: string;
  otpWid: string; serviceWid: string; vehicleWid: string; brandNumber: string; webhookUrl: string;
};
export type AuthkeySettingsInput = { apiKey?: string; clearApiKey?: boolean; otpWid: string; serviceWid: string; vehicleWid: string };

/** Admin Settings → Authkey (server-checked admin only). The API key is write-only; only its last 4 characters come back. */
export async function authkeySettings(save?: AuthkeySettingsInput): Promise<AuthkeySettings> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('UNAUTHORIZED');
  const response = await fetch('/api/send-whatsapp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(save ? { type: 'authkey_settings_save', ...save } : { type: 'authkey_settings_get' }),
  });
  const body = (await response.json().catch(() => null)) as (AuthkeySettings & { error?: string }) | null;
  if (!response.ok || !body) throw new Error(body?.error ?? `HTTP_${response.status}`);
  return body;
}

/** Admin-only custom message; resolves with the phones the provider accepted. Errors never throw. */
export async function sendAdminWhatsApp(phones: string[], message: string, onProgress?: (done: number, sent: number) => void) {
  const accepted: string[] = [];
  for (let i = 0; i < phones.length; i += WHATSAPP_CHUNK_SIZE) {
    const result = await postWhatsApp({ type: 'admin', phones: phones.slice(i, i + WHATSAPP_CHUNK_SIZE), message });
    accepted.push(...(result?.results?.filter(r => r.ok).map(r => r.phone) ?? []));
    onProgress?.(Math.min(i + WHATSAPP_CHUNK_SIZE, phones.length), accepted.length);
  }
  return accepted;
}
