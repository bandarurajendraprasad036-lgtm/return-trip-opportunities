import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Official WhatsApp Business API through Authkey.io (brand number 917995799088).
 * - Messages the app starts (OTP, welcome, 8 AM, invites, broadcasts) must use a Meta-approved template (`wid`).
 *   Each template carries the whole message in one variable {{1}}, which WhatsApp does not allow to contain line breaks.
 * - Replies to someone who wrote to us in the last 24 hours go as free text through the conversation API.
 */
const TEMPLATE_ENDPOINT = 'https://console.authkey.io/restapi/requestjson.php';
const CONVERSATION_ENDPOINT = 'https://console.authkey.io/restapi/convjson.php';
export const DEFAULT_BRAND_NUMBER = '917995799088';
export const DEFAULT_SERVICE_WID = '60026';
export const DEFAULT_VEHICLE_WID = '60025';
export const TEMPLATE_VARIABLE_MAX = 900;
const CONFIG_TTL_MS = 60_000;

export type AuthkeyConfig = { apiKey: string; otpWid: string; serviceWid: string; vehicleWid: string; brandNumber: string; webhookToken: string };
export type SendResult = { phone: string; ok: boolean; error?: string };
export type NoticeKind = 'service' | 'vehicle';

type SettingsRow = { api_key: string | null; otp_wid: string | null; service_wid: string | null; vehicle_wid: string | null; brand_number: string | null; webhook_token: string | null };

let cached: { at: number; config: AuthkeyConfig } | null = null;
export const forgetAuthkeyConfig = () => { cached = null; };

const clean = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Admin Settings values (private table, server only); `AUTHKEY_API_KEY` in Vercel wins over a saved key. */
export async function readAuthkeyConfig(db: SupabaseClient): Promise<AuthkeyConfig> {
  if (cached && Date.now() - cached.at < CONFIG_TTL_MS) return cached.config;
  const { data, error } = await db.from('whatsapp_provider_settings').select('api_key,otp_wid,service_wid,vehicle_wid,brand_number,webhook_token').eq('id', 1).maybeSingle();
  if (error) console.error('[authkey] settings read failed', error.message);
  const row = (data ?? {}) as Partial<SettingsRow>;
  const config: AuthkeyConfig = {
    apiKey: clean(process.env['AUTHKEY_API_KEY']) || clean(row.api_key),
    otpWid: clean(process.env['AUTHKEY_OTP_WID']) || clean(row.otp_wid),
    serviceWid: clean(row.service_wid) || DEFAULT_SERVICE_WID,
    vehicleWid: clean(row.vehicle_wid) || DEFAULT_VEHICLE_WID,
    brandNumber: (clean(row.brand_number) || DEFAULT_BRAND_NUMBER).replace(/\D/g, ''),
    webhookToken: clean(process.env['AUTHKEY_WEBHOOK_TOKEN']) || clean(row.webhook_token),
  };
  cached = { at: Date.now(), config };
  return config;
}

export const newWebhookToken = () => randomBytes(24).toString('base64url');

export function tokenMatches(given: unknown, expected: string) {
  if (!expected || typeof given !== 'string' || !given) return false;
  const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest();
  return timingSafeEqual(digest(given), digest(expected));
}

/**
 * A template variable must be a single line: line breaks become " | ", runs of spaces shrink (WhatsApp rejects more
 * than four in a row) and long messages are cut at a word with "…" so the template is never refused for length.
 */
export function oneLine(text: string, max = TEMPLATE_VARIABLE_MAX) {
  const flat = text.split(/\r?\n/).map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | ').replace(/\t/g, ' ');
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const at = cut.lastIndexOf(' ');
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).trimEnd()}…`;
}

/** Authkey answers 200 with a JSON message; only a log id or a "submitted/success" answer counts as accepted. */
function accepted(body: unknown, raw: string) {
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    if (record['LogID'] ?? record['logid'] ?? record['log_id'] ?? record['LogId'] ?? record['wamid'] ?? record['message_id']) return true;
    if (record['status'] === false || record['success'] === false) return false;
    const message = String(record['Message'] ?? record['message'] ?? record['msg'] ?? record['status'] ?? '');
    if (/invalid|error|fail|insufficient|unauthori[sz]ed|not\s+(allowed|found|approved)|expired|blocked/i.test(message)) return false;
    return /success|submitted|sent|queued|accepted|true/i.test(message);
  }
  return /success|submitted/i.test(raw);
}

async function post(endpoint: string, apiKey: string, payload: Record<string, unknown>, mobile: string, timeoutMs: number): Promise<SendResult> {
  const phone = `+91${mobile}`;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Basic ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const raw = (await response.text().catch(() => '')).slice(0, 500);
    if (!response.ok) {
      console.error('[authkey] rejected', response.status, raw.slice(0, 200));
      return { phone, ok: false, error: `HTTP_${response.status}` };
    }
    let body: unknown = null;
    try { body = JSON.parse(raw); } catch { /* plain-text answer */ }
    if (accepted(body, raw)) return { phone, ok: true };
    console.error('[authkey] not accepted', raw.slice(0, 200));
    return { phone, ok: false, error: 'NOT_ACCEPTED' };
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    console.error('[authkey] request failed', error instanceof Error ? error.message : error);
    return { phone, ok: false, error: timedOut ? 'TIMEOUT' : 'NETWORK_ERROR' };
  }
}

/** One approved template with its {{1}} variable (bodyValues "1"). */
export async function sendTemplate(config: AuthkeyConfig, mobile: string, wid: string, values: Record<string, string>, timeoutMs = 15_000) {
  if (!config.apiKey || !wid) return { phone: `+91${mobile}`, ok: false, error: 'NOT_CONFIGURED' } satisfies SendResult;
  return post(TEMPLATE_ENDPOINT, config.apiKey, { country_code: '91', mobile, wid, type: 'text', bodyValues: values }, mobile, timeoutMs);
}

/** Free-text reply inside the 24-hour window that opens when the member writes to 917995799088. */
export async function sendConversationText(config: AuthkeyConfig, mobile: string, text: string, timeoutMs = 15_000) {
  if (!config.apiKey) return { phone: `+91${mobile}`, ok: false, error: 'NOT_CONFIGURED' } satisfies SendResult;
  return post(CONVERSATION_ENDPOINT, config.apiKey, { mobile: `91${mobile}`, message_type: 'text', brand_number: config.brandNumber, message: text }, mobile, timeoutMs);
}

export const noticeWid = (config: AuthkeyConfig, kind: NoticeKind) => (kind === 'vehicle' ? config.vehicleWid : config.serviceWid);

/** A message the app starts: the Vehicle (60025) or Service (60026) template with the text as {{1}}. */
export const sendNoticeWith = (config: AuthkeyConfig, mobile: string, text: string, kind: NoticeKind = 'service') =>
  sendTemplate(config, mobile, noticeWid(config, kind), { '1': oneLine(text) });
