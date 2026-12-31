import type { SupabaseClient } from '@supabase/supabase-js';
import { ORG_CHAT_BELL_KEY, orgChatBellOn } from '@/lib/org-chat-help';

type Sender = 'member' | 'ai' | 'admin';

const admin = async () => (await import('@/integrations/supabase/client.server')).supabaseAdmin as unknown as SupabaseClient;

async function save(db: SupabaseClient, memberId: string, sender: Sender, body: string) {
  const result = await db.from('org_chat_messages').insert({ member_id: memberId, sender, body: body.slice(0, 3000) });
  if (result.error) throw new Error(`ORG_CHAT_SAVE_FAILED: ${result.error.message}`);
}

/** With Bell ON (admin panel), every member message rings each admin; tapping it opens that member's chat. */
async function ringAdmins(db: SupabaseClient, memberId: string, body: string) {
  const setting = await db.from('app_settings').select('value').eq('key', ORG_CHAT_BELL_KEY).maybeSingle();
  if (setting.error || !orgChatBellOn(setting.data?.value)) return;
  const [profile, admins] = await Promise.all([
    db.from('profiles').select('full_name,phone').eq('id', memberId).maybeSingle(),
    db.from('user_roles').select('user_id').eq('role', 'admin'),
  ]);
  const recipients = (admins.data ?? []).map(row => row.user_id as string).filter(id => id !== memberId);
  if (!recipients.length) return;
  const who = `${profile.data?.full_name?.trim() || 'సభ్యులు'}${profile.data?.phone ? ` (${profile.data.phone})` : ''}`;
  const quote = body.replace(/\s+/g, ' ').slice(0, 160);
  const inserted = await db.from('notifications').insert(recipients.map(user_id => ({
    user_id, admin_bell: true, org_chat_member: memberId, message: `💬 మా సంస్థతో చాట్: ${who} — "${quote}"`,
  })));
  if (inserted.error) console.error('[org-chat] admin bell failed', inserted.error.message);
}

/** The member's own message: saved first, then the admin bell (a bell failure never loses the message). */
export async function saveMemberMessage(memberId: string, body: string) {
  const db = await admin();
  await save(db, memberId, 'member', body);
  await ringAdmins(db, memberId, body).catch(error => console.error('[org-chat] admin bell failed', error instanceof Error ? error.message : error));
}

export async function saveAiReply(memberId: string, body: string) {
  await save(await admin(), memberId, 'ai', body);
}

async function requireAdmin(db: SupabaseClient, adminId: string) {
  const role = await db.from('user_roles').select('user_id').eq('user_id', adminId).eq('role', 'admin').maybeSingle();
  if (role.error || !role.data) throw new Error('ADMIN_ONLY');
}

export type OrgChatDeleteTarget = { messageId: string } | { memberId: string } | { all: true };

/** Admin-only delete: one message, one member's whole thread, or every chat. */
export async function deleteOrgChat(adminId: string, target: OrgChatDeleteTarget) {
  const db = await admin();
  await requireAdmin(db, adminId);
  const remove = db.from('org_chat_messages').delete({ count: 'exact' });
  const result = 'messageId' in target ? await remove.eq('id', target.messageId)
    : 'memberId' in target ? await remove.eq('member_id', target.memberId)
    : await remove.not('id', 'is', null);
  if (result.error) throw new Error(`ORG_CHAT_DELETE_FAILED: ${result.error.message}`);
  return result.count ?? 0;
}

/** Only an admin (checked here from user_roles, never from the browser) can reply; the member gets a notice. */
export async function saveAdminReply(adminId: string, memberId: string, body: string) {
  const db = await admin();
  await requireAdmin(db, adminId);
  const member = await db.from('profiles').select('id').eq('id', memberId).maybeSingle();
  if (member.error || !member.data) throw new Error('MEMBER_NOT_FOUND');
  await save(db, memberId, 'admin', body);
  const notice = await db.from('notifications').insert({ user_id: memberId, org_chat_member: memberId, message: '💬 గాయత్రి వన్ అడ్మిన్ మీ చాట్‌కు రిప్లై ఇచ్చారు. "మా సంస్థతో చాట్ చేయండి" తెరిచి చూడండి.' });
  if (notice.error) console.error('[org-chat] member notice failed', notice.error.message);
}
