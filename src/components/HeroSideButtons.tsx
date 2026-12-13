import { useState } from 'react';
import { Headset, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ADMIN_WHATSAPP } from '@/components/AboutDialog';
import { AssistantDialog } from '@/components/AssistantDialog';

const PILL = 'h-auto min-h-12 gap-1.5 rounded-full bg-royal px-2.5 py-1.5 text-left text-xs font-bold leading-tight';

function TwoLines({ first, second }: { first: string; second: string }) {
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

export function WhatsAppPill() {
  return <Button asChild variant="outline" className={PILL}>
    <a href={ADMIN_WHATSAPP} target="_blank" rel="noopener noreferrer" aria-label="మాతో వాట్సప్ చాట్ చేయండి">
      <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
      <TwoLines first="మాతో వాట్సప్" second="చాట్ చేయండి" />
    </a>
  </Button>;
}
