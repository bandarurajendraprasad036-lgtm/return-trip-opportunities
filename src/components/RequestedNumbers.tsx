import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Phone, Share2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { ContactCallRow } from '@/components/ContactCallRow';
import { useMe } from '@/lib/session';
import sharingImage from '@/assets/gayatri-one-sharing-clean.jpg';
import { appShareUrl, type ContactEntry } from '@/lib/village-contacts';
import { SHARE_POSTER_MESSAGE } from '@/lib/wrong-question';

type RequestedResult = { contacts: ContactEntry[]; total: number; paid: boolean; unlocked: boolean; signed_in: boolean };
const SITE_LINK = 'https://www.gayatrione.com';
const POSTER_TEXT = `గాయత్రి వన్ (Gayatri One) — మన ఊరి ప్లంబర్, ఎలక్ట్రీషియన్, వాహనాలు అందరి నంబర్లు ఒకేచోట: ${SITE_LINK}`;

/** Phones send the poster photo itself with the site link; anywhere else WhatsApp opens with the app link. */
async function sharePoster() {
  try {
    const blob = await (await fetch(sharingImage)).blob();
    const file = new File([blob], 'gayatri-one.jpg', { type: blob.type || 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: POSTER_TEXT });
      return true;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return false;
  }
  window.open(appShareUrl(), '_blank', 'noopener,noreferrer');
  return true;
}

/**
 * "ఇదిగో మీరు అడిగిన … నంబర్స్": 3 real numbers from the directory for this area and category.
 * Paid members see them straight away. Free members see them blurred until they share the poster;
 * the server sends names and phones only after that, so nothing is hidden only by CSS.
 */
export function RequestedNumbers({ area, category, label }: { area: string; category: string; label: string }) {
  const id = useId();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const town = area.trim() || 'all';
  const queryKey = ['requested-numbers', town.toLowerCase(), category.toLowerCase(), me?.id ?? 'guest'];
  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('requested_service_numbers', { _area: town, _category: category });
      if (error) throw error;
      return data as unknown as RequestedResult;
    },
  });
  const [sharing, setSharing] = useState(false);
  const [sharedAsGuest, setSharedAsGuest] = useState(false);

  const share = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      if (!(await sharePoster())) return;
      if (!me) { setSharedAsGuest(true); return; }
      await supabase.rpc('record_contact_share', { _town: town, _kind: 'service', _category: category || null, _section: null });
      await qc.invalidateQueries({ queryKey: ['requested-numbers'] });
      await qc.invalidateQueries({ queryKey: ['service-priority'] });
    } finally {
      setSharing(false);
    }
  };

  const result = query.data;
  const contacts = (result?.contacts ?? []).slice(0, 3);
  const open = !!result?.unlocked;

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-xl border-2 border-gold bg-card p-3 text-card-foreground">
      <h2 id={`${id}-title`} className="flex items-center gap-2 text-lg font-extrabold text-gold text-balance">
        <Phone aria-hidden="true" className="size-5 shrink-0" /><span>ఇదిగో మీరు అడిగిన <span translate="no">{label}</span> నంబర్స్</span>
      </h2>
      {query.isPending && <p role="status" className="text-sm">నంబర్లు వస్తున్నాయి…</p>}
      {query.isError && <div className="flex items-center gap-2"><p role="alert" className="text-sm">నంబర్లు రాలేదు.</p><Button size="sm" variant="outline" onClick={() => void query.refetch()}>మళ్ళీ చూడండి</Button></div>}
      {result && contacts.length === 0 && <p className="text-pretty leading-relaxed">ఈ ప్రాంతంలో ఈ నంబర్లు ఇంకా మా డైరెక్టరీలో లేవు. కింద నిర్వాహకుడిని అడగండి — మేము తెప్పించి మీకు పంపుతాం.</p>}

      {contacts.length > 0 && open && <ul className="flex flex-col gap-2" aria-label={`${label}: ${contacts.length} నంబర్లు`}>
        {contacts.map(contact => <ContactCallRow key={contact.id} contact={contact} />)}
      </ul>}

      {contacts.length > 0 && !open && <div className="flex flex-col gap-3">
        <div role="region" aria-label="నంబర్లు చూడటానికి షేర్ చేయండి" className="flex flex-col gap-3 rounded-lg border border-gold bg-background p-3">
          <img src={sharingImage} alt="గాయత్రి వన్ పోస్టర్ — మీరు షేర్ చేసే ఫోటో" width={640} height={640} loading="lazy"
            className="mx-auto aspect-square w-full max-w-64 rounded-lg border object-cover" />
          <p className="text-pretty text-sm font-bold leading-relaxed">{SHARE_POSTER_MESSAGE}</p>
          <Button type="button" className="min-h-12 gap-2 whitespace-normal text-base" aria-busy={sharing} disabled={sharing} onClick={() => void share()}>
            <Share2 aria-hidden="true" className="size-5 shrink-0" />📲 ఫోటో షేర్ చేసి 3 నంబర్లు చూడండి
          </Button>
          {sharedAsGuest && <Button asChild variant="outline" className="min-h-12 whitespace-normal"><Link to="/auth">షేర్ చేశారు — లాగిన్ అయ్యి నంబర్లు చూడండి</Link></Button>}
        </div>
        <ul aria-label={`${label}: ${contacts.length} నంబర్లు షేర్ చేసిన తర్వాత కనిపిస్తాయి`} className="pointer-events-none flex select-none flex-col gap-2">
          {contacts.map(contact => <li key={contact.id} className="flex min-h-16 items-center justify-between gap-2 rounded-lg border p-3">
            <span aria-hidden="true" className="flex flex-col blur-sm"><span className="font-bold">పేరు ●●●●●</span><span className="text-sm">98●●● ●●●●●</span></span>
            <span translate="no" className="text-sm font-bold text-muted-foreground">{contact.label}</span>
          </li>)}
        </ul>
      </div>}
    </section>
  );
}
