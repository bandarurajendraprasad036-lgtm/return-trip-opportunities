import { useState } from 'react';
import { Download, Globe } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ShareWhatsAppButton } from '@/components/ShareWhatsAppButton';
import { SITE_LINK } from '@/lib/competition-boxes';
import { downloadPoster, useCompetitionPromo } from '@/lib/competition-promo';

/** Home competition poster/banner the admin manages: poster, how-to-vote text, Visit Website, download and share. */
export function CompetitionPromoBanner() {
  const { data: promo } = useCompetitionPromo();
  const [saving, setSaving] = useState(false);
  if (!promo?.bannerEnabled || (!promo.bannerText.trim() && !promo.bannerImage)) return null;
  const image = promo.bannerImage;

  const save = async () => {
    if (!image || saving) return;
    setSaving(true);
    try { await downloadPoster(image); toast.success('పోస్టర్ డౌన్‌లోడ్ అయింది'); }
    catch { toast.error('పోస్టర్ డౌన్‌లోడ్ కాలేదు; మళ్లీ ప్రయత్నించండి'); }
    finally { setSaving(false); }
  };

  return <article aria-labelledby="ipl-promo-title" className="flex flex-col gap-3 overflow-hidden rounded-xl border-2 border-gold bg-card p-3 text-card-foreground">
    <h2 id="ipl-promo-title" className="sr-only">పోటీలు · IPL ఫ్యాన్ ఓటింగ్</h2>
    {image && <img src={image} width={756} height={1344} loading="lazy" decoding="async"
      alt="IPL ఫ్యాన్ ఓటింగ్ పోస్టర్: మీ ఫేవరెట్ IPL టీమ్ ఏది? SRH, RCB, CSK, MI, KKR, GT, RR, DC, LSG, PBKS — www.gayatrione.com లో బెల్ కొట్టి ఓటు వేయండి"
      className="mx-auto h-auto w-full max-w-sm rounded-lg" />}
    {promo.bannerText.trim() && <p className="whitespace-pre-line text-pretty text-base font-semibold leading-relaxed">{promo.bannerText}</p>}
    <div className="flex flex-col gap-2">
      <Button asChild variant="outline" className="h-auto min-h-12 gap-2 border-gold text-base">
        <a href={SITE_LINK} target="_blank" rel="noopener noreferrer"><Globe aria-hidden="true" className="size-5" />Visit Website · www.gayatrione.com<span className="sr-only"> (కొత్త ట్యాబ్‌లో)</span></a>
      </Button>
      <ShareWhatsAppButton />
      {image && <Button type="button" variant="ghost" className="min-h-11 gap-2" onClick={() => void save()} disabled={saving}>
        <Download aria-hidden="true" className="size-5" />{saving ? 'డౌన్‌లోడ్ అవుతోంది…' : 'పోస్టర్ డౌన్‌లోడ్ చేసుకోండి'}
      </Button>}
    </div>
  </article>;
}
