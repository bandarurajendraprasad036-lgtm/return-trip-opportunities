import { useState } from 'react';
import { CheckCircle2, Loader2, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { indianMobile } from '@/lib/horoscope-offer';
import { RASHI_LABELS, findRashi, rashiLabel } from '@/lib/rashi-search';
import { sendRashiForecast } from '@/lib/rashi-forecast.functions';
import { useLanguage } from '@/lib/language';

/** Home: "which rashi does well in 2027?" → the chosen rashi's 2027 phalalu on the WhatsApp number given. */
export function RashiSearch() {
  const [query, setQuery] = useState('');
  const [rashi, setRashi] = useState<number | null>(null);
  const [notFound, setNotFound] = useState(false);

  const search = () => {
    const found = findRashi(query);
    setNotFound(found === null);
    if (found !== null) setRashi(found);
  };

  return <div className="flex flex-col gap-2">
    <form role="search" className="flex items-center gap-2 rounded-full border-2 border-gold bg-card p-1 pl-4"
      onSubmit={event => { event.preventDefault(); search(); }}>
      <Label htmlFor="rashi-search" className="sr-only">2027 రాశి ఫలాలు వెతకండి</Label>
      <Input id="rashi-search" value={query} onChange={event => { setQuery(event.target.value); setNotFound(false); }} maxLength={40} autoComplete="off"
        placeholder="ఈ సంవత్సరం (2027) ఏ రాశి వారికి బాగుంటుందో తెలుసుకోండి..."
        className="h-11 min-w-0 flex-1 border-0 bg-transparent px-0 text-sm text-foreground shadow-none placeholder:font-light placeholder:text-muted-foreground focus-visible:ring-0" />
      <Button type="submit" size="icon" className="size-11 shrink-0 rounded-full" aria-label="రాశి ఫలాలు వెతకండి"><Search aria-hidden="true" /></Button>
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const label = rashiLabel(rashi);

  const send = async () => {
    const mobile = indianMobile(phone);
    if (!mobile) { setError('6, 7, 8 లేదా 9 తో మొదలయ్యే 10 అంకెల WhatsApp నంబర్ ఇవ్వండి'); return; }
    setError('');
    setBusy(true);
    try { await sendRashiForecast({ data: { rashi, phone: mobile, language } }); setSentTo(mobile); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'పంపలేకపోయాం, మళ్ళీ ప్రయత్నించండి'); }
    finally { setBusy(false); }
  };

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="flex max-w-[calc(100%-1.5rem)] flex-col gap-4 p-4 sm:max-w-md">
      <DialogTitle className="text-xl text-gold">{label} · 2027</DialogTitle>
      {sentTo ? <div role="status" className="flex flex-col items-center gap-3 py-4 text-center">
          <CheckCircle2 className="size-12 text-success" aria-hidden="true" />
          <DialogDescription className="text-pretty text-base font-bold leading-relaxed">మీ {label} 2027 పూర్తి డీటెయిల్స్ {sentTo} WhatsApp కు పంపాం!</DialogDescription>
          <Button type="button" className="min-h-12 w-full" onClick={onClose}>సరే</Button>
        </div>
        : <form className="flex flex-col gap-3" onSubmit={event => { event.preventDefault(); void send(); }}>
          <DialogDescription className="text-pretty text-[15px] leading-relaxed text-foreground">
            మీ {label} 2027 పూర్తి డీటెయిల్స్ మీ WhatsApp కు పంపబడతాయి. దయచేసి మీ WhatsApp నంబర్ ఇవ్వండి (లేదా వేరే వారి కోసం అయితే వారి మొబైల్ నంబర్ ఇవ్వండి — వారి డీటెయిల్స్ నేరుగా వారి మొబైల్ WhatsApp కే వెళ్తాయి).
          </DialogDescription>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rashi-phone">10 అంకెల WhatsApp నంబర్</Label>
            <Input id="rashi-phone" type="tel" inputMode="numeric" value={phone} onChange={event => setPhone(event.target.value)} maxLength={14} autoComplete="tel-national" className="min-h-11" required />
          </div>
          {error && <p role="alert" className="text-sm font-bold text-destructive">{error}</p>}
          <Button type="submit" disabled={busy} className="min-h-12 bg-success font-extrabold text-success-foreground hover:bg-success/90">
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}{busy ? 'పంపుతున్నాం…' : 'WhatsApp కు పంపండి'}
          </Button>
        </form>}
    </DialogContent>
  </Dialog>;
}
