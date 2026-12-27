import { useState } from 'react';
import { Lock, Share2 } from 'lucide-react';
import { ContactActions } from '@/components/ContactActions';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { shareGayatriImage } from '@/lib/share-gayatri-image';
import { Button } from '@/components/ui/button';
import { PeerTripLink } from '@/components/LiveTracking';

type Contact = { name: string; phone: string | null };

/**
 * The ringer's number stays locked until the member shares the Gayatri One image;
 * pressing Share unlocks it straight away.
 */
export function BellNoticeContact({ notificationId, ringer, onChat }: { notificationId: string; ringer?: string | null; onChat?: () => void }) {
  const [contact, setContact] = useState<Contact | null>(null);
  const [busy, setBusy] = useState(false);

  const shareAndUnlock = async () => {
    setBusy(true);
    try {
      if (!(await shareGayatriImage())) return;
      const r = await supabase.rpc('bell_notice_contact', { _notification: notificationId });
      if (r.error) throw r.error;
      const found = r.data as unknown as Contact | null;
      if (!found) { toast.error('ఈ వివరాలు ఇప్పుడు అందుబాటులో లేవు'); return; }
      setContact(found);
    } catch {
      toast.error('నంబర్ రాలేదు. మళ్ళీ ప్రయత్నించండి.');
    } finally { setBusy(false); }
  };

  if (contact) return <div className="flex flex-col gap-2 rounded-md border-2 border-gold p-3">
    <p translate="no" className="break-words font-bold">{contact.name}</p>
    {contact.phone
      ? <p translate="no" className="font-semibold">+91 {contact.phone}</p>
      : <p className="text-sm">వీరు నంబర్ దాచి ఉంచారు. Chat ద్వారా మాట్లాడండి.</p>}
    <ContactActions peer={ringer} phone={contact.phone} name={contact.name || 'గంట కొట్టిన వారు'} onChat={onChat} />
    <PeerTripLink peerId={ringer} />
  </div>;

  return <div className="flex flex-col gap-2 rounded-md border-2 border-dashed border-gold p-3">
    <ContactActions peer={ringer} phone={null} name="గంట కొట్టిన వారు" onChat={onChat} />
    <p className="flex items-start gap-2 text-sm font-semibold leading-relaxed">
      <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-gold" />
      మీరు మా యాప్ షేర్ ఇమేజ్‌ను మీ వాట్సాప్ స్టేటస్‌తో పాటు మరో నలుగురికి షేర్ చేసిన తర్వాతనే ఈ వ్యక్తి యొక్క ఫోన్ నంబర్, పూర్తి వివరాలు మీకు కనిపిస్తాయి.
    </p>
    <Button type="button" className="min-h-12 w-full whitespace-normal text-base" disabled={busy} onClick={() => void shareAndUnlock()}>
      <Share2 aria-hidden="true" />{busy ? 'షేర్ అవుతోంది…' : 'షేర్ చేసి నంబర్ చూడండి'}
    </Button>
  </div>;
}
