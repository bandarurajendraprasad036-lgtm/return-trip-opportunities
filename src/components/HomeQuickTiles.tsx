import { useEffect, useState } from 'react';
import { CalendarDays, ChevronRight, Trophy } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { PanchangBox, usePanchang } from '@/components/PanchangBox';
import { ReferralDhamaka } from '@/components/ReferralDhamaka';
import { indianDay } from '@/lib/daily-devotional';
import { useGrowthOffers } from '@/lib/growth-offers';
import { useLanguage } from '@/lib/language';
import { OPEN_REFERRAL_BOARD } from '@/lib/referral-board-event';

type Open = 'panchang' | 'referral' | null;

/**
 * Home: two small boxes side by side, today's tithi & nakshatra on the left and the referral dhamaka on the right.
 * Touching one opens its full details.
 */
export function HomeQuickTiles() {
  const [open, setOpen] = useState<Open>(null);
  const { data: offers } = useGrowthOffers();
  const referralOn = offers?.referral.enabled ?? false;
  const today = indianDay(new Date());
  const { data: panchang } = usePanchang(today, useLanguage() === 'te');

  useEffect(() => {
    const show = () => setOpen('referral');
    window.addEventListener(OPEN_REFERRAL_BOARD, show);
    return () => window.removeEventListener(OPEN_REFERRAL_BOARD, show);
  }, []);

  return <>
    <div className={`grid gap-2 ${referralOn ? 'grid-cols-2' : 'grid-cols-1'}`}>
      <button type="button" onClick={() => setOpen('panchang')} aria-haspopup="dialog"
        className="flex min-h-24 flex-col items-start gap-1 rounded-xl border-2 border-gold p-2.5 text-left text-on-royal outline-none focus-visible:ring-2 focus-visible:ring-gold">
        <span className="flex w-full items-center gap-1 text-sm font-extrabold leading-tight text-gold">
          <CalendarDays className="size-4 shrink-0" aria-hidden="true" /><span className="min-w-0 flex-1 text-pretty">నేటి తిథి & నక్షత్రం</span>
          <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </span>
        {panchang ? <span className="flex flex-col text-xs leading-snug" translate="no">
            <span className="line-clamp-1">{panchang.tithi}</span>
            <span className="line-clamp-1 opacity-90">{panchang.nakshatra}</span>
          </span>
          : <span className="text-xs opacity-80">లెక్కిస్తున్నాం…</span>}
      </button>
      {referralOn && offers && <button type="button" onClick={() => setOpen('referral')} aria-haspopup="dialog"
        className="flex min-h-24 flex-col items-start gap-1 rounded-xl border-2 border-gold bg-card p-2.5 text-left text-card-foreground outline-none focus-visible:ring-2 focus-visible:ring-gold">
        <span className="flex w-full items-center gap-1 text-sm font-extrabold leading-tight text-gold">
          <Trophy className="size-4 shrink-0" aria-hidden="true" /><span className="min-w-0 flex-1 text-pretty">రిఫరల్ ధమాకా</span>
          <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </span>
        <span className="line-clamp-2 text-xs leading-snug">{offers.referral.prizes[0] ?? offers.referral.title}</span>
      </button>}
    </div>

    <Dialog open={open !== null} onOpenChange={next => { if (!next) setOpen(null); }}>
      <DialogContent className="max-h-[92svh] max-w-[calc(100%-1.5rem)] overflow-y-auto overscroll-contain bg-royal p-3 sm:max-w-md">
        <DialogTitle className="sr-only">{open === 'referral' ? 'రిఫరల్ ధమాకా' : 'నేటి తిథి & నక్షత్రం'}</DialogTitle>
        <DialogDescription className="sr-only">పూర్తి వివరాలు</DialogDescription>
        {open === 'panchang' && <PanchangBox />}
        {open === 'referral' && <ReferralDhamaka />}
      </DialogContent>
    </Dialog>
  </>;
}
