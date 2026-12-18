import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellOff, BellRing, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { ContactCallRow } from '@/components/ContactCallRow';
import { GiveNumberForm } from '@/components/GiveNumberForm';
import { visibleContacts, type ContactEntry } from '@/lib/village-contacts';

/** "నంబర్ పంపండి" opens the form for this request; "Mute" stops every future community request for this member. */
export function CommunityAskActions({ ask }: { ask: string }) {
  const qc = useQueryClient();
  const [giving, setGiving] = useState(false);
  const [sent, setSent] = useState(false);
  const muted = useQuery({
    queryKey: ['community-notices-muted'],
    queryFn: async () => { const r = await supabase.rpc('my_community_notices_muted'); if (r.error) throw r.error; return r.data === true; },
  });
  const setMuted = async (value: boolean) => {
    const r = await supabase.rpc('set_community_notices_muted', { _muted: value });
    if (r.error) { toast.error('మార్చలేకపోయాం. మళ్ళీ ప్రయత్నించండి.'); return; }
    qc.setQueryData(['community-notices-muted'], value);
    toast.success(value ? 'సరే, ఇకపై ఇలాంటి నోటిఫికేషన్లు పంపము.' : 'కమ్యూనిటీ నోటిఫికేషన్లు మళ్ళీ వస్తాయి.');
  };

  return <div className="flex flex-col gap-2 px-1">
    {sent && <p role="status" className="text-sm font-bold text-gold">ధన్యవాదాలు! మీరు పంపిన నంబర్ అడిగిన వారికి చేరుతుంది.</p>}
    {giving
      ? <div className="rounded-lg border border-gold p-3"><GiveNumberForm target={{ ask }} submitLabel="నంబర్ పంపండి" onSaved={() => { setSent(true); setGiving(false); }} /></div>
      : <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" className="min-h-12 flex-1 gap-2 text-base" onClick={() => setGiving(true)}><Send aria-hidden="true" className="size-5" />నంబర్ పంపండి</Button>
        {muted.data
          ? <Button type="button" variant="outline" className="min-h-12 flex-1 gap-2 whitespace-normal" onClick={() => void setMuted(false)}><BellRing aria-hidden="true" className="size-5" />మళ్ళీ నోటిఫికేషన్లు పంపండి</Button>
          : <Button type="button" variant="outline" className="min-h-12 flex-1 gap-2 whitespace-normal" onClick={() => void setMuted(true)}><BellOff aria-hidden="true" className="size-5" />నోటిఫికేషన్లు వద్దు (Mute)</Button>}
      </div>}
  </div>;
}

type AskNumbers = { town: string; category: string; ready: boolean; contacts: ContactEntry[] } | null;

/** The 3 numbers that answered this member's request, each with Call and WhatsApp. */
export function CommunityReadyNumbers({ ask }: { ask: string }) {
  const query = useQuery({
    queryKey: ['community-ask-numbers', ask],
    queryFn: async () => { const r = await supabase.rpc('my_community_ask_numbers', { _ask: ask }); if (r.error) throw r.error; return r.data as unknown as AskNumbers; },
  });
  if (query.isPending) return <p role="status" className="px-1 text-sm">నంబర్లు వస్తున్నాయి…</p>;
  if (query.isError) return <Button variant="outline" size="sm" onClick={() => void query.refetch()}>నంబర్లు మళ్ళీ చూడండి</Button>;
  const contacts = visibleContacts(query.data).map(c => ({ ...c, source: 'answer' as const, label: query.data?.category ?? null }));
  if (!contacts.length) return null;
  return <ul className="flex flex-col gap-2 rounded-lg border-2 border-gold p-2" aria-label={`${query.data?.category ?? ''} 3 నంబర్లు`}>
    {contacts.map(contact => <ContactCallRow key={contact.id} contact={contact} />)}
  </ul>;
}
