import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Share2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { contactTown } from '@/lib/vehicle-contacts';
import { NO_NUMBERS_MESSAGE, SHARE_TO_SEE_MORE, appShareUrl, askedLine, visibleContacts, type ContactKind, type ContactSection, type RevealResult } from '@/lib/village-contacts';
import { ContactCallRow } from '@/components/ContactCallRow';
import { GiveNumberForm } from '@/components/GiveNumberForm';
import { ViralUnlock } from '@/components/ViralUnlock';

/**
 * Three numbers at a time for a village and section. The next three open after sharing the app on WhatsApp.
 * With no numbers at all, the visitor can give numbers they know and the members of that area are asked.
 */
export function VillageContacts({ town, kind, category, section, title }: { town: string; kind: ContactKind; category?: string | undefined; section?: ContactSection | undefined; title: string }) {
  const id = useId();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const place = contactTown(town);
  const args = { _town: place, _kind: kind, _category: category ?? null, _section: section ?? null };
  const queryKey = ['village-contacts', place.toLowerCase(), kind, (category ?? '').toLowerCase(), section ?? '', me?.id ?? 'guest'];
  const query = useQuery({
    queryKey,
    enabled: place.length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('reveal_village_contacts', { ...args, _next: false });
      if (error) throw error;
      const exact = data as unknown as RevealResult;
      if (!category || visibleContacts(exact).length || exact.has_more) return { result: exact, allCategories: false };
      // Stored numbers are often saved under a general name ("Goods Vehicle"), so show the whole section instead of nothing.
      const wide = await supabase.rpc('reveal_village_contacts', { ...args, _category: null, _next: false });
      if (wide.error) throw wide.error;
      const all = wide.data as unknown as RevealResult;
      return visibleContacts(all).length ? { result: all, allCategories: true } : { result: exact, allCategories: false };
    },
  });
  const [askingMore, setAskingMore] = useState(false);
  const [shared, setShared] = useState(false);
  const [opening, setOpening] = useState(false);
  if (place.length < 2) return null;

  const result = query.data?.result;
  const allCategories = query.data?.allCategories ?? false;
  const contacts = visibleContacts(result);

  const recordShare = () => {
    setShared(true);
    if (me) void supabase.rpc('record_contact_share', { _town: place, _kind: kind, _category: category ?? null, _section: section ?? null });
  };
  const openNext = async () => {
    setOpening(true);
    const { data, error } = await supabase.rpc('reveal_village_contacts', { ...args, ...(allCategories ? { _category: null } : {}), _next: true });
    setOpening(false);
    if (error) { toast.error('నంబర్లు రాలేదు. మళ్ళీ ప్రయత్నించండి.'); return; }
    const next = data as unknown as RevealResult;
    if (next.need_share) { setShared(false); toast.error('ముందు WhatsApp లో షేర్ చేయండి.'); return; }
    qc.setQueryData(queryKey, { result: next, allCategories });
    setAskingMore(false); setShared(false);
    toast.success('తర్వాతి 3 నంబర్లు వచ్చాయి.');
  };

  return <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-xl border-2 border-gold bg-card p-3 text-card-foreground">
    <h2 id={`${id}-title`} className="flex items-center gap-2 text-lg font-extrabold text-gold text-balance">
      <Users aria-hidden="true" className="size-5 shrink-0" /><span translate="no">{place}</span> · {title}
    </h2>
    {query.isPending && <p role="status" className="text-sm">నంబర్లు వస్తున్నాయి…</p>}
    {query.isError && <div className="flex items-center gap-2"><p role="alert" className="text-sm">నంబర్లు రాలేదు.</p><Button size="sm" variant="outline" onClick={() => void query.refetch()}>మళ్ళీ చూడండి</Button></div>}

    {allCategories && contacts.length > 0 && <p className="text-sm leading-relaxed"><span translate="no">{category}</span> నంబర్లు విడిగా లేవు. ఈ ఊరిలోని అన్ని నంబర్లు చూపిస్తున్నాం - ఫోన్ చేసి అడగండి.</p>}
    {contacts.length > 0 && <ul className="flex flex-col gap-2" aria-label={`${title}: 3 నంబర్లు`}>
      {contacts.map(contact => <ContactCallRow key={`${contact.source}-${contact.id}`} contact={contact} />)}
    </ul>}
    {result?.viral_locked && contacts.some(contact => contact.locked) && <ViralUnlock onUnlocked={() => void qc.invalidateQueries({ queryKey: ['village-contacts'] })} />}

    {result?.has_more && !result.viral_locked && !askingMore && <Button type="button" variant="outline" className="min-h-12 whitespace-normal" onClick={() => setAskingMore(true)}>మరిన్ని నంబర్లు చూడండి · More numbers</Button>}
    {result?.has_more && askingMore && <div role="region" aria-label="మరిన్ని నంబర్లు" className="flex flex-col gap-2 rounded-lg border border-gold p-3">
      <p className="text-pretty font-bold leading-relaxed">{SHARE_TO_SEE_MORE}</p>
      {me ? <>
        <Button asChild className="min-h-12 gap-2 text-base"><a href={appShareUrl()} target="_blank" rel="noopener noreferrer" onClick={recordShare}><Share2 aria-hidden="true" className="size-5" />WhatsApp లో షేర్ చేయండి</a></Button>
        <Button type="button" variant={shared ? 'default' : 'outline'} className="min-h-12 whitespace-normal" disabled={!shared || opening} onClick={() => void openNext()}>
          {opening ? 'తెరుస్తున్నాం…' : '10 మందికి షేర్ చేశాను — తర్వాతి 3 నంబర్లు చూపించండి'}
        </Button>
      </> : <Button asChild className="min-h-12"><Link to="/auth">లాగిన్ అయ్యి షేర్ చేయండి</Link></Button>}
    </div>}

    {result && result.total === 0 && <div className="flex flex-col gap-3">
      <p className="text-pretty font-bold leading-relaxed">{NO_NUMBERS_MESSAGE}</p>
      {askedLine(result.asked) && <p role="status" className="text-sm leading-relaxed text-muted-foreground">{askedLine(result.asked)}</p>}
      {me
        ? <GiveNumberForm target={{ town: place, kind, category }} />
        : <Button asChild variant="outline" className="min-h-12"><Link to="/auth">నంబర్ ఇవ్వడానికి లాగిన్ అవ్వండి</Link></Button>}
    </div>}
  </section>;
}
