import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { escalationFor } from '@/lib/admin-escalation';

/**
 * Chat with Admin → AI bot: a money or urgent message from a signed-in member becomes one Admin dashboard alert
 * (one per member per day, with the latest message) and a bell on each admin's phone. The kind is decided here
 * from the text itself, never from the browser.
 */
export const escalateToAdmin = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ message: z.string().trim().min(2).max(1000) }).parse(input))
  .handler(async ({ data, context }) => {
    const kind = escalationFor(data.message);
    if (!kind) return { escalated: false };
    const db = (await import('@/integrations/supabase/client.server')).supabaseAdmin as unknown as SupabaseClient;
    // The admin sees who wrote, so they can answer; members never see the admin's number in return.
    const profile = await db.from('profiles').select('full_name,phone').eq('id', context.userId).maybeSingle();
    const who = `${profile.data?.full_name?.trim() || 'సభ్యులు'}${profile.data?.phone ? ` (${profile.data.phone})` : ''}`;
    const day = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
    const label = kind === 'payment' ? 'డబ్బుల విషయం' : 'అత్యవసర విషయం';
    const quote = data.message.replace(/\s+/g, ' ').slice(0, 300);
    const raised = await db.rpc('raise_admin_alert', {
      _kind: kind,
      _key: `assistant-chat:${context.userId}:${day}`,
      _te: `💬 Chat with Admin · ${label}: ${who} — "${quote}"`,
      _en: `Chat with Admin · ${kind === 'payment' ? 'money' : 'urgent'}: ${who} — "${quote}"`,
      _details: `user ${context.userId}\n${data.message.slice(0, 1500)}`,
    });
    if (raised.error) { console.error('[escalate] alert failed', raised.error.message); throw new Error('ESCALATION_FAILED'); }
    const admins = await db.from('user_roles').select('user_id').eq('role', 'admin');
    if (admins.data?.length) {
      await db.from('notifications').insert(admins.data.map(row => ({ user_id: row.user_id, admin_bell: true, message: `💬 ${label}: ${who} — "${quote.slice(0, 160)}"` })));
    }
    return { escalated: true };
  });
