import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { FileText, Headset, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ADMIN_WHATSAPP } from '@/components/AboutDialog';
import { AssistantDialog } from '@/components/AssistantDialog';
import { translateText, useLanguage } from '@/lib/language';

const PILL = 'h-auto min-h-12 max-w-full gap-1.5 whitespace-normal rounded-full bg-royal px-2.5 py-1.5 text-left text-xs font-bold leading-tight';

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
      <Headset className="size-4 shrink-0" aria-hidden="true" />
      <TwoLines first="నిర్వాహకుడితో" second="మాట్లాడండి" />
    </Button>
    <AssistantDialog open={open} onOpenChange={setOpen} />
  </>;
}

/** Top-right: the free marriage / job biodata maker, with a small "ఉచితం" badge on top. */
export function BiodataPill() {
  return <Button asChild variant="outline" className={`${PILL} relative`}>
    <Link to="/biodata" aria-label="పెళ్లి / జాబ్ బయోడేటా · ఉచితం">
      <span className="absolute -top-2.5 right-2 rounded-full bg-gold px-2 py-0.5 text-xs font-extrabold leading-none text-royal">ఉచితం</span>
      <FileText className="size-4 shrink-0" aria-hidden="true" />
      <TwoLines first="పెళ్లి / జాబ్" second="బయోడేటా" />
    </Link>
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
