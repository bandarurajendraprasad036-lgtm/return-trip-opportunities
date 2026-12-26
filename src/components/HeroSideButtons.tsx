import { useEffect, useState } from 'react';
import { Download, MessageCircle, Phone } from 'lucide-react';
import { toast } from 'sonner';
import { isStandalone, promptInstall, useInstallPrompt } from '@/lib/install-prompt';
import { safeLocal } from '@/lib/safe-storage';
import { Button } from '@/components/ui/button';
import { ADMIN_WHATSAPP } from '@/components/AboutDialog';
import { AssistantDialog } from '@/components/AssistantDialog';
import { translateText, useLanguage } from '@/lib/language';

const PILL = 'h-auto min-h-12 gap-1.5 rounded-full bg-royal px-2.5 py-1.5 text-left text-xs font-bold leading-tight';

/** Telugu splits the label over two short lines; other languages show the translated full label. */
function TwoLines({ first, second }: { first: string; second: string }) {
  const language = useLanguage();
  if (language !== 'te') return <span className="max-w-24">{translateText(`${first} ${second}`, language)}</span>;
  return <span className="flex flex-col" translate="no"><span>{first}</span><span>{second}</span></span>;
}

/** The two pills on the bell's shoulders: the AI assistant on the left, the Admin's WhatsApp on the right. */
export function AssistantPill() {
  const [open, setOpen] = useState(false);
  return <>
    <Button type="button" variant="outline" className={PILL} aria-label="నిర్వాహకుడితో మాట్లాడండి" onClick={() => setOpen(true)}>
      <Phone className="size-4 shrink-0" aria-hidden="true" />
      <TwoLines first="నిర్వాహకుడితో" second="మాట్లాడండి" />
    </Button>
    <AssistantDialog open={open} onOpenChange={setOpen} />
  </>;
}

/** Right of the bell: one touch opens the browser's own "Install" pop-up; pulses gently until the app is on the phone. */
export function InstallPill() {
  const prompt = useInstallPrompt();
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setInstalled(isStandalone() || safeLocal.getItem('gayatri-installed-confirmed') === '1');
    const done = () => setInstalled(true);
    window.addEventListener('appinstalled', done);
    return () => window.removeEventListener('appinstalled', done);
  }, []);
  const install = async () => {
    if (installed && isStandalone()) { toast.info('గాయత్రి వన్ యాప్ ఇప్పటికే మీ ఫోన్‌లో ఉంది'); return; }
    const outcome = await promptInstall();
    if (outcome === 'accepted') { setInstalled(true); toast.success('గాయత్రి వన్ మీ హోమ్ స్క్రీన్‌పై వస్తోంది'); }
    else if (outcome === 'unavailable' && /iPad|iPhone|iPod/.test(navigator.userAgent)) toast.info('Share నొక్కి “Add to Home Screen” ఎంచుకోండి');
    else if (outcome === 'unavailable') toast.info(installed ? 'గాయత్రి వన్ యాప్ ఇప్పటికే మీ ఫోన్‌లో ఉంది' : 'యాప్ సిద్ధమవుతోంది — కొద్ది సెకన్లలో మళ్ళీ టచ్ చేయండి');
  };
  return <Button type="button" variant="outline" onClick={() => void install()} data-ready={prompt ? 'true' : 'false'}
    aria-label="యాప్ డౌన్‌లోడ్ · Download app" className={`${PILL} ${installed ? '' : 'install-pulse'}`}>
    <Download className="size-4 shrink-0" aria-hidden="true" />
    <TwoLines first="యాప్" second="డౌన్‌లోడ్" />
  </Button>;
}

export function WhatsAppPill() {
  return <Button asChild variant="outline" className={PILL}>
    <a href={ADMIN_WHATSAPP} target="_blank" rel="noopener noreferrer" aria-label="మాతో వాట్సప్ చాట్ చేయండి">
      <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
      <TwoLines first="మాతో వాట్సప్" second="చాట్ చేయండి" />
    </a>
  </Button>;
}
