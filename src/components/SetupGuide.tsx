import { useEffect, useId, useState } from 'react';
import { Bell, CheckCircle2, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { browserPermission } from '@/lib/browser-notifications';
import { isStandalone, promptInstall, useInstallPrompt } from '@/lib/install-prompt';
import { safeLocal } from '@/lib/safe-storage';
import { rememberSetupPhone, setupPhoneFromUrl } from '@/lib/setup-link';

const INSTALLED_KEY = 'gayatri-installed-confirmed';

/**
 * Opened from the WhatsApp registration link: two big steps, install the app and allow the bell.
 * The bell step taps the home bell itself, so permission, login and device registration follow the same
 * path as everywhere else. The number in the link only fills in the login; it never signs anyone in.
 */
export function SetupGuide() {
  const id = useId();
  const install = useInstallPrompt();
  const [phone, setPhone] = useState<string | null>(null);
  const [installed, setInstalled] = useState(false);
  const [bellOn, setBellOn] = useState(false);
  const [installHelp, setInstallHelp] = useState(false);

  useEffect(() => {
    const fromLink = setupPhoneFromUrl(window.location.search);
    setPhone(fromLink);
    if (fromLink) rememberSetupPhone(fromLink);
    const refresh = () => {
      setInstalled(isStandalone() || safeLocal.getItem(INSTALLED_KEY) === '1');
      setBellOn(browserPermission() === 'granted');
    };
    refresh();
    const onInstalled = () => { safeLocal.setItem(INSTALLED_KEY, '1'); refresh(); };
    window.addEventListener('appinstalled', onInstalled);
    document.addEventListener('visibilitychange', refresh);
    const timer = window.setInterval(refresh, 2000);
    return () => { window.removeEventListener('appinstalled', onInstalled); document.removeEventListener('visibilitychange', refresh); window.clearInterval(timer); };
  }, []);

  if (!phone) return null;

  const installApp = async () => {
    const outcome = await promptInstall();
    if (outcome === 'accepted') { safeLocal.setItem(INSTALLED_KEY, '1'); setInstalled(true); }
    else if (outcome === 'unavailable') setInstallHelp(true);
  };

  const allowBell = () => {
    const bell = document.querySelector<HTMLButtonElement>('button.home-temple-trigger, button.home-bell');
    if (bell) { bell.scrollIntoView({ behavior: 'smooth', block: 'center' }); bell.click(); }
  };

  return <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-xl border-2 border-gold bg-royal p-4 text-on-royal">
    <h2 id={`${id}-title`} className="text-balance text-center text-xl font-extrabold text-gold">స్వాగతం అన్నయ్యా! ఈ 2 పనులు చేస్తే చాలు</h2>

    <Button type="button" size="xl" variant={installed ? 'outline' : 'secondary'} className="h-16 w-full justify-start gap-3 text-left text-lg font-bold"
      onClick={() => void installApp()} disabled={installed} aria-describedby={installHelp ? `${id}-install-help` : undefined}>
      {installed ? <CheckCircle2 aria-hidden="true" className="size-7 shrink-0" /> : <Download aria-hidden="true" className="size-7 shrink-0" />}
      <span>{installed ? '1. యాప్ ఇన్‌స్టాల్ అయింది' : '📲 1. యాప్ డౌన్‌లోడ్ చేయండి'}</span>
    </Button>
    {installHelp && !installed && <p id={`${id}-install-help`} className="rounded-lg bg-background p-3 text-sm leading-relaxed text-foreground">
      {install === null && /iphone|ipad/i.test(navigator.userAgent)
        ? 'iPhone: Safari లో కింద Share (⬆️) బటన్ నొక్కి "Add to Home Screen" ఎంచుకోండి.'
        : 'Chrome లో పైన ⋮ (మూడు చుక్కలు) నొక్కి "Install app" / "Add to Home screen" ఎంచుకోండి.'}
    </p>}

    <Button type="button" size="xl" variant={bellOn ? 'outline' : 'secondary'} className="h-16 w-full justify-start gap-3 text-left text-lg font-bold"
      onClick={allowBell} disabled={bellOn}>
      {bellOn ? <CheckCircle2 aria-hidden="true" className="size-7 shrink-0" /> : <Bell aria-hidden="true" className="size-7 shrink-0" />}
      <span>{bellOn ? "2. గంట 'Allow' అయింది" : "🔔 2. గంట నొక్కి 'Allow' చేయండి"}</span>
    </Button>

    <p role="status" className="text-center text-sm leading-relaxed">
      {installed && bellOn ? 'అన్నీ పూర్తయ్యాయి! 🎉 ఇక మీ ఊరి పనులు నేరుగా మీ ఫోన్‌కే వస్తాయి.' : "బ్రౌజర్ అడిగినప్పుడు 'Allow' పై టచ్ చేయండి."}
    </p>
  </section>;
}
