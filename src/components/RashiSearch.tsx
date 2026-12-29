import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, MessageCircle, Search, Send } from 'lucide-react';
import { BellGate, needsBellGate } from '@/components/horoscope/BellGate';
import { useMe } from '@/lib/session';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { indianMobile, typedMobile, whatsappChatLink } from '@/lib/horoscope-offer';
import { JATHAKAM_OFFER, RASHI_LABELS, RASHI_YEAR, findRashi, ownWhatsappLink, panchangamLine, rashiLabel, withPromo } from '@/lib/rashi-search';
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

/**
 * Nothing is sent by the app and the forecast is not shown on the site: both buttons open the visitor's own WhatsApp
 * with the full phalalu typed, so it is free, needs no Authkey balance and works any number of times, for any rashi.
 */
function RashiShareDialog({ rashi, onClose }: { rashi: number; onClose: () => void }) {
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const label = rashiLabel(rashi);
  const { data: me, isPending: meLoading } = useMe();
  const [bellDone, setBellDone] = useState(false);
  // Same as AI jathakam: the bell first (Chrome Allow + login), so notifications keep reaching them.
  const gate = !bellDone && (meLoading || needsBellGate(!!me));
  const full = useQuery({ queryKey: ['rashi-share', rashi], queryFn: () => getRashiShareText({ data: { rashi } }), staleTime: Infinity, retry: 2 });
  // Until the saved forecast loads (or if it cannot), the exact numbers and the link still go.
  const text = full.data?.text
    ?? withPromo(`🔔 గాయత్రి వన్ · ${label} ${RASHI_YEAR} రాశి ఫలాలు\n\n${panchangamLine(rashi)}\n\nపూర్తి ఫలాలు ఉచితంగా: https://gayatrione.com\n\n${JATHAKAM_OFFER}`);

  const sendToNumber = () => {
    const mobile = indianMobile(phone);
    if (!mobile) { setError('6, 7, 8 లేదా 9 తో మొదలయ్యే WhatsApp నంబర్ ఇవ్వండి (0, +91, 91 తో అయినా సరే)'); return; }
    setError('');
    window.open(whatsappChatLink(mobile, text), '_blank', 'noopener,noreferrer');
  };

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="flex max-h-[92svh] max-w-[calc(100%-1.5rem)] flex-col gap-4 overflow-y-auto overscroll-contain p-4 sm:max-w-md">
      <DialogTitle className="text-xl text-gold">{label} · {RASHI_YEAR}</DialogTitle>
      {gate && <>
        <DialogDescription className="sr-only">{label} {RASHI_YEAR} రాశి ఫలాల కోసం ముందు గంట కొట్టండి</DialogDescription>
        {meLoading
          ? <p role="status" className="flex items-center justify-center gap-2 py-6"><Loader2 className="size-6 animate-spin text-gold" aria-hidden="true" />వస్తోంది…</p>
          : <BellGate what="రాశి ఫలాలు" onDone={() => setBellDone(true)} />}
      </>}
      {!gate && <>
      <DialogDescription className="text-pretty text-[15px] leading-relaxed text-foreground">
        కింది బటన్ నొక్కితే మీ WhatsApp ఓపెన్ అవుతుంది. {label} {RASHI_YEAR} పూర్తి ఫలాలు (ఆదాయం-వ్యయం అంకెలు, పని, కుటుంబం, మంచి నెలలు) రెడీగా ఉంటాయి. మీకే లేదా ఎవరికైనా, ఎన్నిసార్లయినా ఉచితంగా పంపండి.
      </DialogDescription>
      <Button asChild className="h-auto min-h-14 whitespace-normal bg-success text-base font-extrabold text-success-foreground hover:bg-success/90">
        <a href={ownWhatsappLink(text)} target="_blank" rel="noopener noreferrer">
          <MessageCircle aria-hidden="true" />నా {RASHI_YEAR} రాశి ఫలాలు WhatsApp లో పొందండి
        </a>
      </Button>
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
      </>}
    </DialogContent>
  </Dialog>;
}
