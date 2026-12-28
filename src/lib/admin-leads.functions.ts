import { createServerFn } from '@tanstack/react-start';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const RECENT_MEMBERS = 400;
const CHECK_BATCH = 25;

export type PendingLead = {
  id: string; name: string; phone: string; place: string; joinedAt: string;
  /** A payment was submitted and is still waiting for the admin, or was rejected. */
  payment: 'pending' | 'rejected' | null; paymentAmount: number | null;
  /** Registered on WhatsApp but has no app account yet. */
  whatsappOnly: boolean;
};

/**
 * Admin → Pending / Unsubscribed leads: recent members (newest 400) who have no active paid plan, with any payment
 * they started but which is still pending or was rejected, so the admin can follow up. Admin only, checked here.
 */
export const listPendingLeads = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PendingLead[]> => {
    const role = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    if (role.error || role.data !== true) throw new Error('Admin only');
    const db = (await import('@/integrations/supabase/client.server')).supabaseAdmin as unknown as SupabaseClient;

    const [members, admins] = await Promise.all([
      db.from('profiles').select('id,full_name,phone,location,created_at').order('created_at', { ascending: false }).limit(RECENT_MEMBERS),
      db.from('user_roles').select('user_id').eq('role', 'admin'),
    ]);
    if (members.error) throw new Error('సభ్యుల వివరాలు రాలేదు');
    const adminIds = new Set((admins.data ?? []).map(row => row.user_id as string));
    const people = (members.data ?? []).filter(row => !adminIds.has(row.id as string));

    // Paid status comes from the same rule the app uses everywhere (has_paid_bell).
    const unpaid: typeof people = [];
    for (let i = 0; i < people.length; i += CHECK_BATCH) {
      const batch = people.slice(i, i + CHECK_BATCH);
      const checks = await Promise.all(batch.map(person => db.rpc('has_paid_bell', { _user: person.id })));
      batch.forEach((person, index) => { if (checks[index]?.data !== true) unpaid.push(person); });
    }

    const ids = unpaid.map(person => person.id as string);
    const payments = ids.length
      ? await db.from('membership_payments').select('user_id,status,amount,created_at').in('user_id', ids).in('status', ['pending', 'rejected']).order('created_at', { ascending: false })
      : { data: [] as { user_id: string; status: string; amount: number }[] };
    const latest = new Map<string, { status: string; amount: number }>();
    for (const row of (payments.data ?? []) as { user_id: string; status: string; amount: number }[]) if (!latest.has(row.user_id)) latest.set(row.user_id, row);

    const memberLeads: PendingLead[] = unpaid.map(person => {
      const payment = latest.get(person.id as string);
      return {
        id: person.id as string, name: (person.full_name as string)?.trim() || '—', phone: (person.phone as string) ?? '',
        place: (person.location as string) ?? '', joinedAt: person.created_at as string,
        payment: payment?.status === 'pending' ? 'pending' : payment?.status === 'rejected' ? 'rejected' : null,
        paymentAmount: payment?.amount ?? null, whatsappOnly: false,
      };
    });

    // People who registered on WhatsApp (7995799088) but never made an app account are leads too.
    const known = new Set((members.data ?? []).map(row => String(row.phone ?? '').replace(/\D/g, '').slice(-10)));
    const onboarding = await db.from('whatsapp_onboarding').select('phone,town,work,menu_choice,started_at,registered_at')
      .is('user_id', null).order('started_at', { ascending: false }).limit(RECENT_MEMBERS);
    const whatsappOnly: PendingLead[] = ((onboarding.data ?? []) as { phone: string; town: string | null; work: string | null; started_at: string | null; registered_at: string | null }[])
      .filter(row => !known.has(String(row.phone).replace(/\D/g, '').slice(-10)))
      .map(row => ({
        id: `wa-${row.phone}`, name: row.work?.trim() ? `WhatsApp · ${row.work.trim()}` : 'WhatsApp లో మాత్రమే', phone: row.phone, place: row.town ?? '',
        joinedAt: row.registered_at ?? row.started_at ?? '', payment: null, paymentAmount: null, whatsappOnly: true,
      }));

    return [...memberLeads, ...whatsappOnly].sort((a, b) => Date.parse(b.joinedAt || '0') - Date.parse(a.joinedAt || '0'));
  });
