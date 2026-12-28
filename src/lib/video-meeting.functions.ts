import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { meetingUrl } from '@/lib/video-meeting';

const INVITE_TEXT = 'వీడియో కాల్‌కు పిలుస్తున్నారు';
const INVITES_PER_10_MIN = 3;

/**
 * The 📹 button in bell lists: a private video meeting room that opens for the caller at once, and an in-app
 * notification (with phone push) carrying the same link for the other member. Video calling stays limited to
 * the admin and ₹749-plan members, checked here on the server.
 */
export const inviteVideoMeeting = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ peer: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    if (data.peer === context.userId) throw new Error('మీకు మీరే కాల్ చేయలేరు');
    const [admin, tier] = await Promise.all([
      context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' }),
      context.supabase.rpc('my_plan_tier'),
    ]);
    if (admin.data !== true && tier.data !== 'p749') throw new Error('వీడియో కాల్స్ ₹749 ప్లాన్‌లో ఉంటాయి');

    const db = (await import('@/integrations/supabase/client.server')).supabaseAdmin as unknown as SupabaseClient;
    const [peer, me] = await Promise.all([
      db.from('profiles').select('id').eq('id', data.peer).maybeSingle(),
      db.from('profiles').select('full_name,hide_name').eq('id', context.userId).maybeSingle(),
    ]);
    if (!peer.data) throw new Error('ఈ మెంబర్ దొరకలేదు');
    // A member is never flooded with invites.
    const recent = await db.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', data.peer)
      .like('message', `%${INVITE_TEXT}%`).gt('created_at', new Date(Date.now() - 600_000).toISOString());
    if ((recent.count ?? 0) >= INVITES_PER_10_MIN) throw new Error('ఇప్పుడే పిలిచారు. కొద్దిసేపటి తర్వాత మళ్ళీ ప్రయత్నించండి');

    const room = `GayatriOne-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const url = meetingUrl(room);
    const who = me.data?.hide_name ? 'గాయత్రి వన్ సభ్యులు' : (me.data?.full_name?.trim() || 'గాయత్రి వన్ సభ్యులు');
    const sent = await db.from('notifications').insert({ user_id: data.peer, message: `📹 ${who} గారు మిమ్మల్ని ${INVITE_TEXT}. ఈ లింక్ నొక్కి చేరండి: ${url}` });
    if (sent.error) throw new Error('పిలుపు పంపలేకపోయాం. మళ్ళీ ప్రయత్నించండి');
    return { url };
  });
