import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Mail, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';

type Contact = { id: string; full_name: string; email: string | null; phone: string; created_at: string; smsVerified: boolean };

/** Gmail sign-ins with the mobile number each member saved, so the admin can call and verify them. */
export function AdminMemberContacts() {
  const { data: me } = useMe();
  const [filter, setFilter] = useState('');
  const contacts = useQuery({
    queryKey: ['admin-member-contacts'],
    enabled: !!me?.isAdmin,
    queryFn: async (): Promise<Contact[]> => {
      const people = await supabase.from('profiles').select('id, full_name, email, phone, created_at').not('email', 'is', null).order('created_at', { ascending: false }).limit(300);
      if (people.error) throw people.error;
      const ids = people.data.map(row => row.id);
      const verified = ids.length ? await supabase.from('phone_verifications').select('user_id').in('user_id', ids) : { data: [] };
      const smsVerified = new Set((verified.data ?? []).map(row => row.user_id));
      return people.data.map(row => ({ ...row, full_name: row.full_name ?? '', phone: row.phone ?? '', smsVerified: smsVerified.has(row.id) }));
    },
  });
  const query = filter.trim().toLowerCase();
  const rows = (contacts.data ?? []).filter(row => !query || row.email?.includes(query) || row.phone.includes(query) || row.full_name.toLowerCase().includes(query));

  return <section className="flex flex-col gap-3 border-y py-4" aria-labelledby="member-contacts-title">
    <h2 id="member-contacts-title" className="text-xl font-bold">Gmail + మొబైల్ నంబర్ · వెరిఫికేషన్</h2>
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
        <p className="break-words font-bold" translate="no">{row.full_name || 'పేరు ఇవ్వలేదు'}</p>
        <p className="flex items-center gap-2 break-all text-sm" translate="no"><Mail className="size-4 shrink-0" aria-hidden="true" />{row.email}</p>
        {row.phone
          ? <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" className="min-h-11"><a href={`tel:+91${row.phone}`}><Phone aria-hidden="true" /><span translate="no">+91 {row.phone}</span></a></Button>
              <span className="text-sm">{row.smsVerified ? 'SMS తో ధృవీకరించారు' : 'ఫోన్ చేసి సరిచూడాలి'}</span>
            </div>
          : <p className="text-sm font-bold text-destructive">మొబైల్ నంబర్ ఇంకా ఇవ్వలేదు</p>}
      </li>)}
    </ul>
  </section>;
}
