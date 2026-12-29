import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MessageCircle, Search, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { HOROSCOPE_WHATSAPP_NUMBER, indianMobile } from '@/lib/horoscope-offer';
import { RASHI_LABELS, findRashi, rashiLabel, rashiRequestText } from '@/lib/rashi-search';
import { useQuery } from '@tanstack/react-query';
import { getRashiShareText, sendRashiForecast } from '@/lib/rashi-forecast.functions';
import { useLanguage } from '@/lib/language';

const GLOW_SEEN_KEY = 'gayatri-rashi-search-touched';

/** Home: "which rashi does well in 2027?" → the chosen rashi's 2027 phalalu on the WhatsApp number given. */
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
    {rashi !== null && <RashiSendDialog rashi={rashi} onClose={() => setRashi(null)} />}
  </div>;
}

function RashiSendDialog({ rashi, onClose }: { rashi: number; onClose: () => void }) {
  const language = useLanguage();
  const [phone, setPhone] = useState('');
  const [sending, setSending] = useState(0);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const label = rashiLabel(rashi);
  const busy = sending > 0;
  const full = useQuery({ queryKey: ['rashi-share', rashi], queryFn: () => getRashiShareText({ data: { rashi } }), staleTime: Infinity, retry: 1 });
  // The whole forecast goes in the shared message; until it loads (or if it fails) a short note with the link does.
  const shareText = encodeURIComponent(full.data?.text ?? `🔔 ${label} 2027 రాశి ఫలాలు (ఆదాయం, వ్యయం, పని, కుటుంబం, మంచి నెలలు) ఉచితంగా చూడండి 👉 https://gayatrione.com`);
  // Shared from the visitor's own WhatsApp: free, unlimited, and works even when the Authkey balance is empty.
  const shareLink = `https://wa.me/?text=${shareText}`;
  const typedMobile = indianMobile(phone);
  const directLink = typedMobile ? `https://wa.me/91${typedMobile}?text=${shareText}` : shareLink;

  // Unlimited: the button never locks, so the same rashi can go to the same or another number again at once.
  const send = async () => {
    const mobile = indianMobile(phone);
    if (!mobile) { setError('6, 7, 8 లేదా 9 తో మొదలయ్యే 10 అంకెల WhatsApp నంబర్ ఇవ్వండి'); return; }
    setError('');
    setSending(count => count + 1);
    try { await sendRashiForecast({ data: { rashi, phone: mobile, language } }); setSentTo(mobile); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'పంపలేకపోయాం, మళ్ళీ ప్రయత్నించండి'); }
    finally { setSending(count => count - 1); }
  };
  const sendAnother = () => { setSentTo(''); setPhone(''); setError(''); };

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="flex max-w-[calc(100%-1.5rem)] flex-col gap-4 p-4 sm:max-w-md">
      <DialogTitle className="text-xl text-gold">{label} · 2027</DialogTitle>
      {sentTo ? <div role="status" className="flex flex-col items-center gap-3 py-4 text-center">
          <CheckCircle2 className="size-12 text-success" aria-hidden="true" />
          <DialogDescription className="text-pretty text-base font-bold leading-relaxed">మీ {label} 2027 పూర్తి డీటెయిల్స్ {sentTo} WhatsApp కు పంపాం!</DialogDescription>
          <Button type="button" className="min-h-12 w-full font-extrabold" onClick={sendAnother}>మరో నంబర్‌కు పంపండి</Button>
          <Button asChild variant="outline" className="min-h-12 w-full font-extrabold">
            <a href={shareLink} target="_blank" rel="noopener noreferrer"><Share2 aria-hidden="true" />WhatsApp లో షేర్ చేయండి</a>
          </Button>
          <Button type="button" variant="ghost" className="min-h-11 w-full" onClick={onClose}>సరే</Button>
        </div>
        : <div className="flex flex-col gap-4">
          <DialogDescription className="text-pretty text-[15px] leading-relaxed text-foreground">
            కింది బటన్ నొక్కి WhatsApp లో Send నొక్కండి. మీ {label} 2027 పూర్తి ఫలాలు (ఆదాయం, వ్యయం, పని, కుటుంబం, మంచి నెలలు) వెంటనే మీ WhatsApp కే వస్తాయి.
          </DialogDescription>
          <Button asChild className="min-h-14 bg-success text-base font-extrabold text-success-foreground hover:bg-success/90">
            <a href={`https://wa.me/${HOROSCOPE_WHATSAPP_NUMBER}?text=${encodeURIComponent(rashiRequestText(rashi))}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden="true" />నా 2027 రాశి ఫలాలు WhatsApp కు పంపండి
            </a>
          </Button>
        <form className="flex flex-col gap-3 border-t pt-4" onSubmit={event => { event.preventDefault(); void send(); }}>
          <p className="text-pretty text-sm font-bold leading-relaxed text-foreground">వేరే వారి కోసం: వారి WhatsApp నంబర్ ఇవ్వండి — ఫలాలు నేరుగా వారి WhatsApp కే వెళ్తాయి.</p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rashi-phone">వారి 10 అంకెల WhatsApp నంబర్</Label>
            <Input id="rashi-phone" type="tel" inputMode="numeric" value={phone} onChange={event => setPhone(event.target.value)} maxLength={14} autoComplete="tel-national" className="min-h-11" required />
          </div>
          {error && <div role="alert" className="flex flex-col gap-2">
            <p className="text-sm font-bold text-destructive">{error}</p>
            <Button asChild className="min-h-12 bg-success font-extrabold text-success-foreground hover:bg-success/90">
              <a href={directLink} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />మీ WhatsApp నుండి నేరుగా పంపండి</a>
            </Button>
          </div>}
          <Button type="submit" variant="outline" aria-busy={busy} className="min-h-12 font-extrabold">
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}{busy ? 'పంపుతున్నాం…' : 'వారి WhatsApp కు పంపండి'}
          </Button>
        </form>
        <Button asChild variant="ghost" className="min-h-12 font-extrabold">
          <a href={shareLink} target="_blank" rel="noopener noreferrer"><Share2 aria-hidden="true" />WhatsApp లో ఎంత మందికైనా షేర్ చేయండి</a>
        </Button>
        </div>}
    </DialogContent>
  </Dialog>;
}
