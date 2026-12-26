import { useState } from 'react';
import { Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SHARE_BUTTON_LABEL } from '@/lib/competition-boxes';
import { promoShareText, sharePosterWithText, useCompetitionPromo } from '@/lib/competition-promo';
import { shareMyCard } from '@/lib/share-card';
import { referralLink } from '@/lib/account-program';
import { useMe } from '@/lib/session';

/** "📲 WhatsApp లో షేర్ చేయండి": the admin's poster + message (with the member's vote, when known). */
export function ShareWhatsAppButton({ votedFor, onShared }: { votedFor?: string | null; onShared?: () => void }) {
  const { data: promo } = useCompetitionPromo();
  const { data: me } = useMe();
  const [busy, setBusy] = useState(false);
  const share = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const code = me?.profile?.referral_code ?? '';
      const text = promoShareText(promo?.shareText, votedFor);
      // Signed-in members share their own card (artwork + photo + referral code); visitors share the admin poster.
      const result = code
        ? await shareMyCard(`${text}\n${referralLink(code)}`, { code, name: me?.profile?.full_name, photoPath: me?.profile?.photo_path })
        : await sharePosterWithText(text, promo?.shareImage ?? null);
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
