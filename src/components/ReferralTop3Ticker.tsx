import { useEffect } from 'react';
import { toast } from 'sonner';
import { useGrowthOffers, type BoardRow } from '@/lib/growth-offers';
import { safeLocal } from '@/lib/safe-storage';
import { useReferralBoard } from '@/components/ReferralDhamaka';
import { openReferralBoard } from '@/lib/referral-board-event';

const SHOWN_KEY = 'g1-top3-shown-day';
const medal = (rank: number) => (rank === 1 ? '🥇' : rank === 2 ? '🥈' : '🥉');
const label = (row: BoardRow) => `${medal(row.rank)} ${row.name}${row.place ? ` (${row.place})` : ''} — ${row.count} రిఫరల్స్`;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

// The full board lives behind the small home box now, so the ticker opens it instead of scrolling to it.
const openBoard = openReferralBoard;

/**
 * Home live ticker with today's top 3, plus a once-a-day pop-up for everyone who opens the site
 * (signed-in members also get the daily bell notice from the server).
 */
export function ReferralTop3Ticker() {
  const { data: offers } = useGrowthOffers();
  const on = (offers?.referral.enabled ?? false) && offers?.ticker?.enabled !== false;
  const board = useReferralBoard(on);
  const top = (board.data?.rows ?? []).slice(0, 3);
  const summary = top.map(label).join('  ·  ');

  useEffect(() => {
    if (!on || !summary || safeLocal.getItem(SHOWN_KEY) === today()) return;
    safeLocal.setItem(SHOWN_KEY, today());
    toast('🏆 రిఫరల్ ధమాకా — ఈరోజు ముందంజలో', { description: summary, duration: 9000, action: { label: 'చూడండి', onClick: openBoard } });
  }, [on, summary]);

  if (!on || !top.length) return null;
  return <section aria-label="రిఫరల్ ధమాకా — ముందంజలో ఉన్న టాప్ 3" className="overflow-hidden rounded-lg border border-gold bg-card text-card-foreground">
    <button type="button" onClick={openBoard} className="flex w-full items-center gap-2 py-2 pl-2 text-left focus-visible:outline-2 focus-visible:outline-gold">
      <span className="shrink-0 rounded bg-primary px-2 py-0.5 text-xs font-extrabold text-primary-foreground">LIVE</span>
      <span className="relative min-w-0 flex-1 overflow-hidden">
        <span className="sr-only">ముందంజలో: {summary}. స్కోర్‌బోర్డ్ చూడండి</span>
        <span aria-hidden="true" className="profile-scroll inline-flex items-center gap-4 whitespace-nowrap text-sm font-bold hover:[animation-play-state:paused]">
          {top.map(row => <span key={row.rank} className="inline-flex items-center gap-1.5" translate="no">
            {row.photo && <img src={row.photo} alt="" width={24} height={24} className="size-6 rounded-full object-cover" />}
            {label(row)}
          </span>)}
        </span>
      </span>
    </button>
  </section>;
}
