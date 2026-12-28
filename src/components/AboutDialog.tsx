import { Link } from '@tanstack/react-router';
import { Info, MessageCircle } from 'lucide-react';
import { AboutVideos } from '@/components/AboutVideos';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

/** The one number shown anywhere in the app and site: the official WhatsApp (Authkey, 24/7 automatic replies). */
export const ADMIN_WHATSAPP = 'https://wa.me/917995799088';

/** Header "మా గురించి": company info and the Gayatri One YouTube videos in one modal. */
export function AboutDialog() {
  return <Dialog>
    <DialogTrigger asChild>
      <Button variant="outline" className="h-auto min-h-11 gap-1 px-2"><Info className="size-5" />మా గురించి</Button>
    </DialogTrigger>
    <DialogContent className="flex max-h-[90svh] flex-col gap-4 overflow-y-auto overscroll-contain">
      <DialogTitle className="text-2xl text-gold">మా గురించి · About Gayatri One</DialogTitle>
      <DialogDescription asChild>
        <div className="flex flex-col gap-2 text-base leading-relaxed text-foreground">
          <p>గాయత్రి వన్ — రిటర్న్ ట్రిప్ వాహనాలు, లోకల్ కార్లు, ఉద్యోగాలు మరియు సేవలను ఒకే చోట కలిపే తెలుగు యాప్. గంట కొట్టండి, పోస్ట్ చేయండి, మీకు దగ్గరలో ఉన్నవాళ్ళతో నేరుగా మాట్లాడండి.</p>
          <p className="text-sm text-muted-foreground">Gayatri One connects return-trip vehicles, local cars, jobs and services in one Telugu app.</p>
        </div>
      </DialogDescription>
      <h2 className="text-xl font-bold" translate="no">గాయత్రి వన్ వీడియోలు · YouTube Videos</h2>
      <AboutVideos />
      <div className="flex flex-col gap-2 border-t pt-4">
        <Button asChild className="min-h-12 text-base">
          <a href={ADMIN_WHATSAPP} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />అడ్మిన్‌కు వాట్సప్ చేయండి</a>
        </Button>
        <Button asChild variant="outline" className="min-h-11"><Link to="/about">పూర్తి పేజీ తెరవండి · Open full page</Link></Button>
      </div>
    </DialogContent>
  </Dialog>;
}
