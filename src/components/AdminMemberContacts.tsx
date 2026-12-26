import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, ChevronDown, CircleCheck, Mail, MessageCircle, Phone, Video } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { startCall } from '@/components/CallManager';
import { AdminMemberProfile } from '@/components/AdminMemberProfile';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';

type Contact = { id: string; full_name: string; email: string | null; phone: string; created_at: string; smsVerified: boolean; blocked: boolean };
type BlockTarget = { id: string; name: string; blocked: boolean };

/** Case-insensitive; every typed word must match; a typed number matches any part of the mobile (+91/spaces ignored). */
export function matchesContact(filter: string, row: { full_name: string; email: string | null; phone: string }) {
  const query = filter.trim().toLowerCase();
  if (!query) return true;
  const mobile = row.phone.replace(/\D/g, '').slice(-10);
  const digits = query.replace(/[\s+()-]/g, '');
  if (/^\d+$/.test(digits)) {
    const bare = digits.length > 10 && digits.startsWith('91') ? digits.slice(2) : digits.length > 10 && digits.startsWith('0') ? digits.slice(1) : digits;
    return mobile.includes(bare);
  }
  const haystack = `${row.full_name} ${row.email ?? ''} ${mobile}`.toLowerCase();
  return query.split(/\s+/).every(word => haystack.includes(word));
}

/** Gmail sign-ins with the mobile number each member saved; closed by default, opens on tap. */
export function AdminMemberContacts() {
  const { data: me } = useMe();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [target, setTarget] = useState<BlockTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const listId = useId();
  const qc = useQueryClient();
  const contacts = useQuery({
    queryKey: ['admin-member-contacts'],
    enabled: !!me?.isAdmin,
    queryFn: async (): Promise<Contact[]> => {
      const people = await supabase.from('profiles').select('id, full_name, email, phone, created_at').not('email', 'is', null).order('created_at', { ascending: false }).limit(300);
      if (people.error) throw people.error;
      const ids = people.data.map(row => row.id);
      const [verified, blocks] = ids.length
        ? await Promise.all([supabase.from('phone_verifications').select('user_id').in('user_id', ids), supabase.from('account_blocks').select('user_id').in('user_id', ids)])
        : [{ data: [] }, { data: [] }];
      const smsVerified = new Set((verified.data ?? []).map(row => row.user_id));
      const blocked = new Set((blocks.data ?? []).map(row => row.user_id));
      return people.data.map(row => ({ ...row, full_name: row.full_name ?? '', phone: row.phone ?? '', smsVerified: smsVerified.has(row.id), blocked: blocked.has(row.id) }));
    },
  });
  const rows = (contacts.data ?? []).filter(row => matchesContact(filter, row));

  async function confirmBlock() {
    if (!target || busy) return;
    setBusy(true);
    try {
      // Admin-only database actions; they also refuse to block another admin.
      if (target.blocked) {
        const result = await supabase.rpc('admin_unblock_account', { _user: target.id });
        if (result.error || !result.data) throw result.error ?? new Error('ACTION_NOT_CONFIRMED');
      } else {
        const result = await supabase.rpc('admin_manage_account', { _user: target.id, _action: 'block' });
        if (result.error || result.data !== 'block') throw result.error ?? new Error('ACTION_NOT_CONFIRMED');
      }
      toast.success(target.blocked ? 'అన్‌బ్లాక్ చేశారు · Unblocked' : 'బ్లాక్ చేశారు · Blocked');
      setTarget(null);
      await qc.invalidateQueries({ queryKey: ['admin-member-contacts'] });
    } catch (error) {
      const text = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? '');
      toast.error(text.includes('ADMIN_PROTECTED') ? 'ఇది నిర్వాహక ఖాతా; మార్చలేరు.' : 'చర్య పూర్తి కాలేదు; మళ్లీ ప్రయత్నించండి.');
    } finally { setBusy(false); }
  }

  return <section className="rounded-lg border bg-card" aria-labelledby="member-contacts-title">
    <h2 id="member-contacts-title" className="m-0">
      <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(value => !value)} className="flex min-h-12 w-full items-center gap-2 p-3 text-left text-lg font-bold">
        <span className="flex-1">Gmail + మొబైల్ నంబర్ వెరిఫికేషన్</span>
        <span className="rounded-full bg-primary px-2.5 py-0.5 text-sm font-bold text-primary-foreground" aria-label={`${contacts.data?.length ?? 0} సభ్యులు`}>{contacts.data?.length ?? '…'}</span>
        <ChevronDown className={`size-5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
    </h2>
    {open && <div id={listId} className="flex flex-col gap-3 border-t p-3">
      <p className="text-sm leading-relaxed text-muted-foreground">Google తో లాగిన్ అయిన సభ్యులు ఇచ్చిన మొబైల్ నంబర్లు. ఫోన్ చేసి సరిచూడండి.</p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="member-contacts-filter">వెతకండి · Search</Label>
        <Input id="member-contacts-filter" value={filter} onChange={event => setFilter(event.target.value)} placeholder="పేరు, Gmail లేదా నంబర్" className="h-11" />
      </div>
      {contacts.isPending && <p role="status">చూస్తున్నాం…</p>}
      {contacts.isError && <p role="alert">జాబితా రాలేదు. <Button variant="link" className="px-1" onClick={() => void contacts.refetch()}>మళ్లీ</Button></p>}
      {contacts.data && rows.length === 0 && <p>ఎవరూ లేరు</p>}
      <ul className="flex flex-col gap-2">
        {rows.map(row => <li key={row.id} className="flex flex-col gap-2 rounded-lg border p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="break-words font-bold" translate="no">{row.full_name || 'పేరు ఇవ్వలేదు'}</p>
            {row.blocked && <span className="shrink-0 rounded bg-destructive px-2 py-0.5 text-xs font-bold text-destructive-foreground">బ్లాక్</span>}
          </div>
          <p className="flex items-center gap-2 break-all text-sm" translate="no"><Mail className="size-4 shrink-0" aria-hidden="true" />{row.email}</p>
          {row.phone
            ? <p className="text-sm"><span translate="no">+91 {row.phone}</span> · {row.smsVerified ? 'ధృవీకరించారు' : 'ఫోన్ చేసి సరిచూడాలి'}</p>
            : <p className="text-sm font-bold text-destructive">మొబైల్ నంబర్ ఇంకా ఇవ్వలేదు</p>}
          <div className="grid grid-cols-2 gap-2">
            {row.phone && <>
              <Button asChild variant="outline" size="sm" className="min-h-10"><a href={`tel:+91${row.phone}`}><Phone aria-hidden="true" />ఫోన్</a></Button>
              <Button asChild variant="outline" size="sm" className="min-h-10"><a href={`https://wa.me/91${row.phone}`} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />చాట్<span className="sr-only"> (WhatsApp కొత్త ట్యాబ్‌లో)</span></a></Button>
            </>}
            <Button variant="outline" size="sm" className="min-h-10" disabled={row.blocked} onClick={() => startCall(row.id, true)}><Video aria-hidden="true" />వీడియో కాల్</Button>
            <Button variant={row.blocked ? 'outline' : 'destructive'} size="sm" className="min-h-10" onClick={() => setTarget({ id: row.id, name: row.full_name || row.email || row.id, blocked: row.blocked })}>
              {row.blocked ? <CircleCheck aria-hidden="true" /> : <Ban aria-hidden="true" />}{row.blocked ? 'అన్‌బ్లాక్' : 'బ్లాక్'}
            </Button>
          </div>
          <AdminMemberProfile userId={row.id} />
        </li>)}
      </ul>
    </div>}
    <Dialog open={target !== null} onOpenChange={value => { if (!value && !busy) setTarget(null); }}>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>{target?.blocked ? 'ఈ ఖాతాను అన్‌బ్లాక్ చేయాలా?' : 'ఈ ఖాతాను బ్లాక్ చేయాలా?'}</DialogTitle>
        <p translate="no" className="break-words">{target?.name}</p>
        <p>{target?.blocked ? 'ఈ వ్యక్తి మళ్లీ లాగిన్ అయి సేవలు ఉపయోగించవచ్చు.' : 'ఈ వ్యక్తి వెంటనే లాగౌట్ అవుతారు, మళ్లీ లాగిన్ కాలేరు.'}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={() => setTarget(null)}>వద్దు</Button>
          <Button variant={target?.blocked ? 'default' : 'destructive'} disabled={busy} onClick={() => void confirmBlock()}>{busy ? 'చేస్తున్నాం…' : 'అవును'}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </section>;
}
