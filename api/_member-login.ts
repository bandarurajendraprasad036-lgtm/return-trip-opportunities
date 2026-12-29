import type { SupabaseClient } from '@supabase/supabase-js';

/** Typed by the site's green button: "Hi GayatriOne Member_K7Q2XD" (no 0/O/1/I, so it is easy to read). */
export const MEMBER_CODE = /\bMember_([A-HJ-NP-Z2-9]{6})\b/i;

export function memberCodeIn(text: string) {
  const match = MEMBER_CODE.exec(text);
  return match ? `Member_${match[1]!.toUpperCase()}` : null;
}

/**
 * "Hi GayatriOne Member_XXXXXX" from a WhatsApp number: that number is the one waiting on the website for this code.
 * WhatsApp itself proves the sender owns the number. The browser that made the code (and alone holds its secret) then
 * signs in to that number's account. Single-use, 10 minutes. Returns false when the message carries no code.
 */
export async function confirmMemberLogin(db: SupabaseClient, mobile: string, name: string | null, text: string, reply: (text: string) => Promise<void>) {
  const code = memberCodeIn(text);
  if (!code) return false;
  const confirmed = await db.from('whatsapp_login_sessions')
    .update({ status: 'confirmed', phone: mobile, wa_name: name?.trim().slice(0, 80) || null, confirmed_at: new Date().toISOString() })
    .eq('code', code).eq('status', 'pending').gt('expires_at', new Date().toISOString()).select('code');
  if (confirmed.error) throw confirmed.error;
  if (!confirmed.data?.length) {
    await reply('⌛ ఈ కోడ్ గడువు ముగిసింది లేదా ఇప్పటికే వాడారు. gayatrione.com లో మళ్ళీ ఆకుపచ్చ WhatsApp బటన్ నొక్కండి 🙏');
    return true;
  }
  await db.from('whatsapp_opt_outs').delete().eq('phone', mobile);
  await reply(`✅ స్వాగతం! మీరు ఇప్పుడు గాయత్రి వన్ మెంబర్ 🙏\nవెబ్‌సైట్‌కు తిరిగి వెళ్ళండి — మీ అకౌంట్ ఆటోమేటిక్‌గా లాగిన్ అవుతుంది.\n\n(ఈ మెసేజ్ మీరు పంపకపోతే దీనిని పట్టించుకోవద్దు. సేవల మెనూ కోసం "Hi" అని పంపండి.)`);
  return true;
}
