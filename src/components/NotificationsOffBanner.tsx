import { useEffect, useState } from 'react';
import { BellOff, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { browserPermission, requestBrowserPermission } from '@/lib/browser-notifications';

/** Shown at the top whenever the phone has notifications switched off or blocked for this app. */
export function NotificationsOffBanner() {
  const [status, setStatus] = useState<string>('granted');
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const update = () => setStatus(browserPermission());
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  if (hidden || (status !== 'denied' && status !== 'default')) return null;
  const blocked = status === 'denied';
  return <div role="alert" className="sticky top-0 z-40 flex items-start gap-2 border-b-2 border-gold bg-royal px-3 py-2 text-on-royal">
    <BellOff className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
    <div className="min-w-0 flex-1 text-sm leading-relaxed">
      <p className="font-bold">మీ ఫోన్ నోటిఫికేషన్లు OFF మోడ్‌లో ఉన్నాయి, ఆన్ చేసుకోండి</p>
      {blocked ? <p>ఫోన్ సెట్టింగ్స్ → యాప్స్ / బ్రౌజర్ → గాయత్రి వన్ → నోటిఫికేషన్లు → Allow ఎంచుకోండి.</p>
        : <Button type="button" size="sm" className="mt-1" onClick={() => void requestBrowserPermission().then(() => setStatus(browserPermission()))}>ఇప్పుడే ఆన్ చేయండి</Button>}
    </div>
    <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label="మూసివేయండి" onClick={() => setHidden(true)}><X /></Button>
  </div>;
}
