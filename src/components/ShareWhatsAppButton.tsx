import { useState } from 'react';
import { Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SHARE_BUTTON_LABEL } from '@/lib/competition-boxes';
import { promoShareText, sharePosterWithText, useCompetitionPromo } from '@/lib/competition-promo';

/** "📲 WhatsApp లో షేర్ చేయండి": the admin's poster + message (with the member's vote, when known). */
export function ShareWhatsAppButton({ votedFor, onShared }: { votedFor?: string | null; onShared?: () => void }) {
  const { data: promo } = useCompetitionPromo();
  const [busy, setBusy] = useState(false);
  const share = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await sharePosterWithText(promoShareText(promo?.shareText, votedFor), promo?.shareImage ?? null);
      if (result !== 'cancelled') onShared?.();
    } catch {
      toast.error('షేర్ కాలేదు; మళ్లీ ప్రయత్నించండి');
    } finally { setBusy(false); }
  };
  return <Button type="button" onClick={() => void share()} disabled={busy} aria-busy={busy}
    className="h-auto min-h-12 gap-2 whitespace-normal text-base">
    <Share2 aria-hidden="true" className="size-5 shrink-0" />{busy ? 'పోస్టర్ సిద్ధం చేస్తున్నాం…' : SHARE_BUTTON_LABEL}
  </Button>;
}
