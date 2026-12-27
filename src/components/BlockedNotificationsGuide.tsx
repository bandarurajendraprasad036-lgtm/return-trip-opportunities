import { BellOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { browserPermission } from '@/lib/browser-notifications';

/** Shown on every bell tap while this site's notifications are blocked: a page cannot re-ask once blocked. */
export function BlockedNotificationsGuide({ open, onOpenChange, onAllowed }: { open: boolean; onOpenChange: (open: boolean) => void; onAllowed: () => void }) {
  const recheck = () => {
    if (browserPermission() === 'granted') { onOpenChange(false); onAllowed(); return; }
    toast.info('ఇంకా బ్లాక్‌లోనే ఉంది. కింది స్టెప్స్ చేసి, పేజీ రీలోడ్ చేసి మళ్ళీ గంట నొక్కండి.');
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        <DialogTitle className="flex items-center gap-2 text-balance text-xl font-extrabold">
          <BellOff className="size-6 shrink-0 text-destructive" aria-hidden="true" />🔔 నోటిఫికేషన్లు బ్లాక్ అయ్యాయి
        </DialogTitle>
        <DialogDescription className="text-pretty text-base font-semibold leading-relaxed text-foreground">
          బెల్ శబ్దం రావాలంటే పైన అడ్రస్ బార్ పక్కన ఉన్న 🔒 / సెట్టింగ్స్ ఐకాన్ నొక్కి Permissions -{'>'} Notifications -{'>'} Allow చేయండి.
        </DialogDescription>
        <ol className="flex list-decimal flex-col gap-1 pl-6 text-base leading-relaxed">
          <li>అడ్రస్ బార్ పక్కన ఉన్న 🔒 (లేదా ⓘ / సెట్టింగ్స్) ఐకాన్ నొక్కండి.</li>
          <li><span translate="no">Permissions</span> (లేదా <span translate="no">Site settings</span>) తెరవండి.</li>
          <li><span translate="no">Notifications</span> → <span translate="no">Allow</span> ఎంచుకోండి.</li>
          <li>పేజీ రీలోడ్ చేసి మళ్ళీ గంట నొక్కండి.</li>
        </ol>
        <div className="flex flex-col gap-2">
          <Button type="button" className="h-auto min-h-12 whitespace-normal" onClick={recheck}>Allow చేశాను · మళ్ళీ చెక్ చేయండి</Button>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>సరే</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
