import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellOff, BellRing, Lock, Plus, Send, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { ContactCallRow } from '@/components/ContactCallRow';
import { GiveNumberForm, pickPhoneContact, type PickedContact } from '@/components/GiveNumberForm';
import { visibleContacts, type ContactEntry } from '@/lib/village-contacts';
import { shareGayatriImage } from '@/lib/share-gayatri-image';

/** "నంబర్ పంపండి" opens the form for this request; "Mute" stops every future community request for this member. */
export function CommunityAskActions({ ask }: { ask: string }) {
  const qc = useQueryClient();
  const [giving, setGiving] = useState(false);
  const [sent, setSent] = useState(false);
  const [initial, setInitial] = useState<PickedContact | undefined>();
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

  // "+": the phone's contact list opens straight away; the picked number fills the form, ready to send.
  const openContacts = async () => {
    const picked = await pickPhoneContact();
    if (picked === 'unsupported') toast.info('ఈ ఫోన్‌లో కాంటాక్ట్ లిస్ట్ ఓపెన్ కాదు (iPhone / కంప్యూటర్). నంబర్ టైప్ చేసి పంపండి.');
    setInitial(picked && picked !== 'unsupported' ? picked : undefined);
    setGiving(true);
  };

  return <div className="flex flex-col gap-2 px-1">
    {sent && <p role="status" className="text-sm font-bold text-gold">ధన్యవాదాలు! మీరు పంపిన నంబర్ అడిగిన వారికి చేరుతుంది.</p>}
    {giving
      ? <div className="rounded-lg border border-gold p-3"><GiveNumberForm key={initial?.phone ?? 'typed'} target={{ ask }} initial={initial} submitLabel="నంబర్ పంపండి" onSaved={() => { setSent(true); setGiving(false); }} /></div>
      : <div className="flex flex-col gap-2 sm:flex-row">
        <div className="flex flex-1 gap-2">
          <Button type="button" className="min-h-12 flex-1 gap-2 text-base" onClick={() => { setInitial(undefined); setGiving(true); }}><Send aria-hidden="true" className="size-5" />నంబర్ పంపండి</Button>
          <Button type="button" variant="outline" className="size-12 shrink-0 border-2 border-gold text-gold" onClick={() => void openContacts()} aria-label="+ ఫోన్ కాంటాక్ట్ లిస్ట్ నుండి నంబర్ పంపండి">
            <Plus aria-hidden="true" className="size-7" strokeWidth={3} />
          </Button>
        </div>
        {muted.data
          ? <Button type="button" variant="outline" className="min-h-12 flex-1 gap-2 whitespace-normal" onClick={() => void setMuted(false)}><BellRing aria-hidden="true" className="size-5" />మళ్ళీ నోటిఫికేషన్లు పంపండి</Button>
          : <Button type="button" variant="outline" className="min-h-12 flex-1 gap-2 whitespace-normal" onClick={() => void setMuted(true)}><BellOff aria-hidden="true" className="size-5" />నోటిఫికేషన్లు వద్దు (Mute)</Button>}
      </div>}
  </div>;
}

type AskNumbers = { town: string; category: string; ready: boolean; locked?: boolean; count?: number; contacts: ContactEntry[] } | null;

/** The 3 numbers that answered this member's request, each with Call and WhatsApp — after the Gayatri One image share. */
export function CommunityReadyNumbers({ ask }: { ask: string }) {
  const [sharing, setSharing] = useState(false);
  const query = useQuery({
    queryKey: ['community-ask-numbers', ask],
    queryFn: async () => { const r = await supabase.rpc('my_community_ask_numbers', { _ask: ask }); if (r.error) throw r.error; return r.data as unknown as AskNumbers; },
  });
  if (query.isPending) return <p role="status" className="px-1 text-sm">నంబర్లు వస్తున్నాయి…</p>;
  if (query.isError) return <Button variant="outline" size="sm" onClick={() => void query.refetch()}>నంబర్లు మళ్ళీ చూడండి</Button>;
  const unlock = async () => {
    setSharing(true);
    try {
      if (!(await shareGayatriImage())) return;
      const r = await supabase.rpc('unlock_community_ask_numbers', { _ask: ask });
      if (r.error) throw r.error;
      await query.refetch();
    } catch { toast.error('నంబర్లు తెరవలేకపోయాం. మళ్ళీ ప్రయత్నించండి.'); }
    finally { setSharing(false); }
  };
  if (query.data?.ready && query.data.locked) return <div className="flex flex-col gap-2 rounded-lg border-2 border-gold p-3">
    <p className="flex items-center gap-2 text-base font-bold"><Lock aria-hidden="true" className="size-5 shrink-0 text-gold" />{query.data.category} {query.data.count ?? 3} నంబర్లు సిద్ధంగా ఉన్నాయి</p>
    <p className="text-sm leading-relaxed">మన గాయత్రి వన్ ఇమేజ్ షేర్ చేయండి — వెంటనే ఆ 3 నంబర్లు ఇక్కడ కనిపిస్తాయి.</p>
    <Button type="button" className="min-h-12 gap-2 text-base" disabled={sharing} onClick={() => void unlock()}><Share2 aria-hidden="true" className="size-5" />{sharing ? 'తెరుస్తున్నాం…' : 'ఇమేజ్ షేర్ చేసి నంబర్లు చూడండి'}</Button>
  </div>;
  const contacts = visibleContacts(query.data).map(c => ({ ...c, source: 'answer' as const, label: query.data?.category ?? null }));
  if (!contacts.length) return null;
  return <ul className="flex flex-col gap-2 rounded-lg border-2 border-gold p-2" aria-label={`${query.data?.category ?? ''} 3 నంబర్లు`}>
    {contacts.map(contact => <ContactCallRow key={contact.id} contact={contact} />)}
  </ul>;
}
