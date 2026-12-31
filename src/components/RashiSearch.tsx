import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { rashiShareBadgeText, recordRashiShare, useRashiShareCount } from '@/lib/rashi-shares';
import { Copy, Loader2, Search, Send, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { indianMobile, typedMobile, whatsappChatLink } from '@/lib/horoscope-offer';
import { RASHI_LABELS, RASHI_YEAR, findRashi, ownWhatsappLink, panchangamLine, rashiLabel, withPromo } from '@/lib/rashi-search';
import { getRashiShareText } from '@/lib/rashi-forecast.functions';

const GLOW_SEEN_KEY = 'gayatri-rashi-search-touched';

/** Home: "which rashi does well in 2027?" → the chosen rashi's full 2027 phalalu, shared from the visitor's own WhatsApp. */
export function RashiSearch() {
  const [query, setQuery] = useState('');
  const [rashi, setRashi] = useState<number | null>(null);
  const [notFound, setNotFound] = useState(false);
  // Glows until the first touch on this device. Read after mount so the server render and the first paint agree.
  const [glowing, setGlowing] = useState(false);
  useEffect(() => {
    try { setGlowing(localStorage.getItem(GLOW_SEEN_KEY) !== '1'); } catch { setGlowing(true); }
  }, []);
  const stopGlow = () => {
    if (!glowing) return;
    setGlowing(false);
    try { localStorage.setItem(GLOW_SEEN_KEY, '1'); } catch { /* private mode: it just glows again next visit */ }
  };

  const search = () => {
    const found = findRashi(query);
    setNotFound(found === null);
    if (found !== null) setRashi(found);
  };

  return <div className="flex flex-col gap-2">
    <form role="search" className={`rashi-box flex items-center gap-2 rounded-full border-2 p-1 pl-4 ${glowing ? 'rashi-glow' : ''}`}
      onPointerDown={stopGlow} onFocusCapture={stopGlow}
      onSubmit={event => { event.preventDefault(); search(); }}>
      <Label htmlFor="rashi-search" className="sr-only">2027 రాశి ఫలాలు వెతకండి</Label>
      <Input id="rashi-search" value={query} onChange={event => { setQuery(event.target.value); setNotFound(false); }} maxLength={40} autoComplete="off"
        placeholder="ఈ సంవత్సరం (2027) ఏ రాశి వారికి బాగుంటుందో తెలుసుకోండి..."
        className="h-11 min-w-0 flex-1 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0" />
      <Button type="submit" size="icon" className="size-11 shrink-0 rounded-full bg-royal text-gold hover:bg-royal/85" aria-label="రాశి ఫలాలు వెతకండి"><Search aria-hidden="true" /></Button>
    </form>
    {notFound && <div role="alert" className="flex flex-col gap-2 rounded-lg bg-card p-2 text-sm text-foreground">
      <p className="text-pretty">రాశి పేరు రాయండి, లేదా కింద ఒకటి ఎంచుకోండి:</p>
      <div className="flex flex-wrap gap-1.5">
        {RASHI_LABELS.map((name, index) => <Button key={name} type="button" size="sm" variant="outline" className="min-h-11" onClick={() => { setNotFound(false); setRashi(index); }}>{name}</Button>)}
      </div>
    </div>}
    {rashi !== null && <RashiShareDialog rashi={rashi} onClose={() => setRashi(null)} />}
  </div>;
}

/** Live total of 2027 rashi shares (only the number), shown even at 0. Hidden while loading, on error, or when the admin switched it OFF. */
export function RashiShareBadge({ className = '' }: { className?: string }) {
  const count = useRashiShareCount().data;
  if (count === null || count === undefined) return null;
  return <p role="status" aria-live="polite" className={`text-pretty rounded-full border border-gold bg-card px-3 py-1 text-center text-xs font-bold leading-snug text-gold ${className}`}>
    {rashiShareBadgeText(count)}
  </p>;
}

/** Home, right of the bell: a gold "ఉచిత 2027 రాశి ఫలాలు" button that opens the same search + WhatsApp share. */
export function RashiButton() {
  const [open, setOpen] = useState(false);
  return <>
    <Button type="button" onClick={() => setOpen(true)}
      className="h-auto min-h-12 max-w-full gap-1.5 whitespace-normal rounded-full border-2 border-gold bg-gold px-3 py-1.5 text-left text-xs font-extrabold leading-tight text-royal shadow-md hover:bg-gold/90">
      <Search className="size-4 shrink-0" aria-hidden="true" />
      <span className="flex flex-col" translate="no"><span>ఉచిత 2027</span><span>రాశి ఫలాలు</span></span>
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-w-[calc(100%-1.5rem)] flex-col gap-3 p-4 sm:max-w-md">
        <DialogTitle className="text-xl text-gold">ఉచిత {RASHI_YEAR} రాశి ఫలాలు</DialogTitle>
        <DialogDescription className="text-pretty text-sm leading-relaxed text-foreground">మీ రాశి పేరు రాసి వెతకండి. పూర్తి ఫలాలు నేరుగా WhatsApp లో షేర్ అవుతాయి.</DialogDescription>
        <RashiShareBadge />
        <RashiSearch />
      </DialogContent>
    </Dialog>
  </>;
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    if (!copied) throw new Error('copy failed');
  }
}

/**
 * The phalalu go straight to the visitor's own WhatsApp (never displayed on the site, never sent through Authkey).
 * "For someone else" opens that person's chat with them typed, so it is free and works any number of times.
 */
function RashiShareDialog({ rashi, onClose }: { rashi: number; onClose: () => void }) {
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const qc = useQueryClient();
  const label = rashiLabel(rashi);
  // 2027 rashi phalalu stay fully open: no login, no profile and no bell / Allow are asked.
  const full = useQuery({ queryKey: ['rashi-share', rashi], queryFn: () => getRashiShareText({ data: { rashi } }), staleTime: Infinity, retry: 2 });
  // Until the saved forecast loads (or if it cannot), the exact numbers and the link still go.
  const text = full.data?.text
    ?? withPromo(`🔔 గాయత్రి వన్ · ${label} ${RASHI_YEAR} రాశి ఫలాలు\n\n${panchangamLine(rashi)}\n\nపూర్తి ఫలాలు ఉచితంగా: https://gayatrione.com`);

  const sendToNumber = () => {
    const mobile = indianMobile(phone);
    if (!mobile) { setError('6, 7, 8 లేదా 9 తో మొదలయ్యే WhatsApp నంబర్ ఇవ్వండి (0, +91, 91 తో అయినా సరే)'); return; }
    setError('');
    recordRashiShare(qc, rashi);
    window.open(whatsappChatLink(mobile, text), '_blank', 'noopener,noreferrer');
  };

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="flex max-h-[92svh] max-w-[calc(100%-1.5rem)] flex-col gap-4 overflow-y-auto overscroll-contain p-4 sm:max-w-md">
      <DialogTitle className="text-xl text-gold">{label} · {RASHI_YEAR}</DialogTitle>
      <DialogDescription className="text-pretty text-[15px] leading-relaxed text-foreground">
        {label} {RASHI_YEAR} పూర్తి ఫలాలు (ఆదాయం-వ్యయం అంకెలు, పని, కుటుంబం, మంచి నెలలు) గాయత్రి వన్ సేవల వివరాలతో కలిపి నేరుగా మీ WhatsApp లో షేర్ అవుతాయి.
      </DialogDescription>
      {/*
        The phalalu are not displayed on the site: the visitor's own WhatsApp opens (they pick the contact) with the
        services promo on top and this rashi's full phalalu below. Free, no Authkey. While the full text is still loading
        the tap waits, so a half message is never shared.
      */}
      <Button asChild className="h-auto min-h-14 whitespace-normal bg-success text-lg font-extrabold text-success-foreground hover:bg-success/90">
        <a href={ownWhatsappLink(text)} target="_blank" rel="noopener noreferrer" aria-busy={full.isPending}
          onClick={event => { if (full.isPending) { event.preventDefault(); return; } recordRashiShare(qc, rashi); }}>
          {full.isPending
            ? <><Loader2 className="animate-spin" aria-hidden="true" />ఫలాలు సిద్ధమవుతున్నాయి…</>
            : <><Share2 aria-hidden="true" />WhatsApp లో షేర్ చేయండి</>}
        </a>
      </Button>
      <div className="flex">
        <Button type="button" variant="outline" className="h-auto min-h-12 flex-1 whitespace-normal font-extrabold"
          onClick={() => void copyText(text).then(() => toast.success('కాపీ అయింది. ఎక్కడైనా పేస్ట్ చేయండి'), () => toast.error('కాపీ కాలేదు, మళ్ళీ ప్రయత్నించండి'))}>
          <Copy aria-hidden="true" />కాపీ చేయండి
        </Button>
      </div>
      <form className="flex flex-col gap-3 border-t pt-4" noValidate onSubmit={event => { event.preventDefault(); sendToNumber(); }}>
        <p className="text-pretty text-sm font-bold leading-relaxed text-foreground">వేరే వారి కోసం: వారి WhatsApp నంబర్ ఇవ్వండి. నేరుగా వారి WhatsApp చాట్ పూర్తి ఫలాలతో ఓపెన్ అవుతుంది.</p>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rashi-phone">వారి WhatsApp నంబర్</Label>
          <Input id="rashi-phone" type="tel" inputMode="tel" value={phone} maxLength={18} autoComplete="tel-national" className="min-h-11" placeholder="98765 43210"
            aria-invalid={!!error} aria-describedby={error ? 'rashi-phone-error' : undefined}
            onChange={event => { setPhone(typedMobile(event.target.value)); setError(''); }} />
        </div>
        {error && <p id="rashi-phone-error" role="alert" className="text-sm font-bold text-destructive">{error}</p>}
        <Button type="submit" variant="outline" className="h-auto min-h-12 whitespace-normal font-extrabold">
          <Send aria-hidden="true" />వారి WhatsApp కు పంపండి
        </Button>
      </form>
    </DialogContent>
  </Dialog>;
}
