import { lazy, Suspense, useId, useState } from 'react';
import { Mic, Search } from 'lucide-react';
import { QUICK_PILLS, type QuickListKind } from '@/lib/quick-pills';

const FamilyAvatarCard = lazy(() => import('@/components/FamilyAvatarCard').then(m => ({ default: m.FamilyAvatarCard })));

/** `list` = a quick-tap pill started this, so the card also offers that full list. */
export type AskStart = { id: number; mode: 'voice' | 'text'; text: string; list?: QuickListKind };

/**
 * Home search bar under "ఏది కావాలన్నా గంట కొట్టు": type and press Enter, tap the mic, or tap a quick pill.
 * Each opens the talking family avatar card right below.
 */
export function HomeAsk() {
  const id = useId();
  const [text, setText] = useState('');
  const [start, setStart] = useState<AskStart | null>(null);

  const ask = (mode: AskStart['mode']) => {
    const question = text.trim();
    if (mode === 'text' && !question) { setStart(current => current ?? { id: Date.now(), mode: 'voice', text: '' }); return; }
    setStart({ id: Date.now(), mode, text: mode === 'text' ? question : '' });
    if (mode === 'text') setText('');
  };

  return <div className="flex w-full flex-col gap-3 px-1">
    <form role="search" className="flex items-center gap-2 rounded-full border-2 border-gold bg-on-royal py-1 pl-4 pr-1"
      onSubmit={event => { event.preventDefault(); ask('text'); }}>
      <Search className="size-5 shrink-0 text-search-hint" aria-hidden="true" />
      <label htmlFor={`${id}-ask`} className="sr-only">మీకు ఏది కావాలో అడగండి</label>
      <input id={`${id}-ask`} type="search" enterKeyHint="send" autoComplete="off" maxLength={500} value={text}
        onChange={event => setText(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault(); }}
        placeholder="మీకు ఏది కావాలో అడగండి..."
        className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-royal outline-none placeholder:text-search-hint" />
      <button type="button" onClick={() => ask('voice')} aria-label="మైక్ నొక్కి మాట్లాడండి · Ask by voice"
        className="grid size-12 shrink-0 place-items-center rounded-full bg-gold text-royal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
        <Mic className="size-6" aria-hidden="true" />
      </button>
    </form>
    <ul aria-label="ఒక్క టచ్‌తో అడగండి · Quick requests" className="quick-pills -mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
      {QUICK_PILLS.map(pill => <li key={pill.id} className="shrink-0 snap-start">
        <button type="button" onClick={() => setStart({ id: Date.now(), mode: 'text', text: pill.ask, list: pill.list })}
          className="flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-gold px-3.5 text-sm font-bold text-gold active:bg-gold active:text-royal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
          <span aria-hidden="true">{pill.icon}</span>{pill.label}
        </button>
      </li>)}
    </ul>
    {start && <Suspense fallback={<p role="status" className="text-center text-sm">వస్తున్నాను…</p>}>
      <FamilyAvatarCard start={start} onClose={() => setStart(null)} />
    </Suspense>}
  </div>;
}
