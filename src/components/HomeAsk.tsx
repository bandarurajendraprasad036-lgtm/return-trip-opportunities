import { lazy, Suspense, useState } from 'react';
import { QUICK_PILLS, type QuickListKind } from '@/lib/quick-pills';

const FamilyAvatarCard = lazy(() => import('@/components/FamilyAvatarCard').then(m => ({ default: m.FamilyAvatarCard })));

/** `list` = a quick-tap pill started this, so the card also offers that full list. */
export type AskStart = { id: number; mode: 'voice' | 'text'; text: string; list?: QuickListKind };

/**
 * Home, under "ఏది కావాలన్నా నన్ను అడుగు": the talking avatar box first (always open, with its mic and
 * typing box), then the 9 quick buttons. Each button sends its request to the avatar, exactly as before.
 */
export function HomeAsk() {
  const [start, setStart] = useState<AskStart | null>(null);

  return <div className="flex w-full flex-col gap-3 px-1">
    <Suspense fallback={<div role="status" className="min-h-64 rounded-2xl border-2 border-gold bg-royal p-4 text-center text-on-royal">వస్తున్నాను…</div>}>
      <FamilyAvatarCard start={start} />
    </Suspense>
    <ul aria-label="ఒక్క టచ్‌తో అడగండి · Quick requests" className="flex flex-col gap-2">
      {QUICK_PILLS.map(pill => <li key={pill.id}>
        <button type="button" onClick={() => setStart({ id: Date.now(), mode: 'text', text: pill.ask, list: pill.list })}
          className="flex min-h-12 w-full items-center gap-3 rounded-full border-2 border-gold px-5 text-left text-base font-bold leading-normal text-gold active:bg-gold active:text-royal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
          <span aria-hidden="true" className="text-xl">{pill.icon}</span><span className="text-pretty">{pill.label}</span>
        </button>
      </li>)}
    </ul>
  </div>;
}
