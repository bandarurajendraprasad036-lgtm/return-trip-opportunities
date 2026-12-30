import { Suspense, lazy, useState } from 'react';
import { MessagesSquare } from 'lucide-react';

// Loaded on the first tap, so the home page does not ship the chat code up front.
const AssistantDialog = lazy(() => import('@/components/AssistantDialog').then(module => ({ default: module.AssistantDialog })));

export const ORG_CHAT_LABEL = 'మీకు గాయత్రి వన్ గురించి ఏ డౌట్ ఉన్నా మా సంస్థతో చాట్ చేయండి';

/**
 * Under the home bell: opens the in-app chat (no WhatsApp, no Authkey cost) for everyone, signed in or not.
 * The chat starts with our details, important links and intro videos.
 */
export function OrgChatButton() {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  return <div className="flex flex-col items-center gap-2 px-3">
    <button type="button" onClick={() => { setOpened(true); setOpen(true); }} data-subscription-exempt
      className="inline-flex min-h-14 max-w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-2 text-center text-lg font-extrabold leading-snug text-primary-foreground shadow-md outline-none transition-transform focus-visible:ring-4 focus-visible:ring-primary/40 active:scale-95">
      <MessagesSquare className="size-6 shrink-0" aria-hidden="true" />
      <span className="text-balance">{ORG_CHAT_LABEL}</span>
    </button>
    {opened && <Suspense fallback={<p role="status" className="text-sm font-bold">చాట్ తెరుచుకుంటోంది…</p>}>
      <AssistantDialog open={open} onOpenChange={setOpen} welcome />
    </Suspense>}
  </div>;
}
