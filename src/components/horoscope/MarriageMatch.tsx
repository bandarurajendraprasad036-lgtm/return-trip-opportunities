import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { IndiaPlaceInput } from '@/components/IndiaPlaceInput';
import { getMemberMarriageMatch } from '@/lib/horoscope-membership.functions';
import type { SavedMembership } from '@/lib/horoscope-member';

type Person = { name: string; date: string; time: string; place: string; latitude: number | null; longitude: number | null };
const EMPTY: Person = { name: '', date: '', time: '', place: '', latitude: null, longitude: null };
type Result = Awaited<ReturnType<typeof getMemberMarriageMatch>>;

const ready = (p: Person) => p.name.trim() && p.date && p.time && p.latitude !== null && p.longitude !== null;

/** Members: boy & girl birth details → each one's lagna, rashi, nakshatra-pada and the Ashtakoota 36-guna score. */
export function MarriageMatch({ membership }: { membership: SavedMembership }) {
  const [boy, setBoy] = useState<Person>(EMPTY);
  const [girl, setGirl] = useState<Person>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);

  const check = async () => {
    if (!ready(boy) || !ready(girl)) { setError('ఇద్దరి పేరు, పుట్టిన తేదీ, సమయం ఇవ్వండి; ఊరు జాబితా నుండి ఎంచుకోండి'); return; }
    setError('');
    setBusy(true);
    const send = (p: Person) => ({ name: p.name.trim(), date: p.date, time: p.time, place: p.place.trim(), latitude: p.latitude!, longitude: p.longitude! });
    try { setResult(await getMemberMarriageMatch({ data: { phone: membership.phone, key: membership.key, boy: send(boy), girl: send(girl) } })); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'ఇప్పుడు కాలేదు, మళ్ళీ ప్రయత్నించండి'); }
    finally { setBusy(false); }
  };

  return <div className="flex flex-col gap-3">
    <form className="flex flex-col gap-3" noValidate onSubmit={event => { event.preventDefault(); void check(); }}>
      <PersonFields id="boy" title="వరుడు (అబ్బాయి)" value={boy} onChange={setBoy} />
      <PersonFields id="girl" title="వధువు (అమ్మాయి)" value={girl} onChange={setGirl} />
      {error && <p role="alert" className="text-sm font-bold text-destructive">{error}</p>}
      <Button type="submit" disabled={busy} className="min-h-12 font-extrabold">
        {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}పొంతన చూడండి
      </Button>
    </form>
    {result && <MatchResult result={result} />}
  </div>;
}

// Updates go through the previous value: picking a place calls onChange and onSelect back to back.
function PersonFields({ id, title, value, onChange }: { id: string; title: string; value: Person; onChange: (update: (previous: Person) => Person) => void }) {
  return <fieldset className="flex flex-col gap-2 rounded-lg border p-3">
    <legend className="px-1 font-extrabold">{title}</legend>
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-name`}>పేరు</Label>
      <Input id={`${id}-name`} value={value.name} maxLength={60} className="min-h-11" onChange={event => { const name = event.target.value; onChange(p => ({ ...p, name })); }} />
    </div>
    <div className="grid grid-cols-2 gap-2">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-date`}>పుట్టిన తేదీ</Label>
        <Input id={`${id}-date`} type="date" min="1900-01-01" value={value.date} className="min-h-11" onChange={event => { const date = event.target.value; onChange(p => ({ ...p, date })); }} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-time`}>సమయం</Label>
        <Input id={`${id}-time`} type="time" value={value.time} className="min-h-11" onChange={event => { const time = event.target.value; onChange(p => ({ ...p, time })); }} />
      </div>
    </div>
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-place`}>పుట్టిన ఊరు (జాబితా నుండి ఎంచుకోండి)</Label>
      <IndiaPlaceInput id={`${id}-place`} value={value.place} maxLength={120} placeholder="ఉదా: తిరుపతి"
        onChange={place => onChange(p => ({ ...p, place, latitude: null, longitude: null }))}
        onSelect={point => onChange(p => ({ ...p, place: point.label ?? p.place, latitude: point.latitude, longitude: point.longitude }))} />
      {value.place && value.latitude === null && <p className="text-xs text-muted-foreground">లగ్నం కోసం జాబితాలోని ఊరిని నొక్కండి.</p>}
    </div>
  </fieldset>;
}

function MatchResult({ result }: { result: Result }) {
  const people = [{ title: 'వరుడు', chart: result.boy }, { title: 'వధువు', chart: result.girl }];
  return <section aria-label="పొంతన ఫలితం" className="flex flex-col gap-3">
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {people.map(({ title, chart }) => <div key={title} className="rounded-lg border p-3 text-sm leading-relaxed">
        <p className="font-extrabold">{title}: {chart.name}</p>
        <p>లగ్నం: {chart.lagnaName}</p>
        <p>రాశి: {chart.rashiName}</p>
        <p>నక్షత్రం: {chart.nakshatraName} {chart.pada}వ పాదం</p>
      </div>)}
    </div>
    <div className="rounded-xl border-2 border-gold p-3 text-center">
      <p className="text-3xl font-extrabold text-gold">{result.match.total} / 36</p>
      <p className="text-pretty font-bold leading-relaxed">{result.match.verdict}</p>
      {result.match.doshas.length > 0 && <p className="mt-1 text-pretty text-sm leading-relaxed">గమనించవలసినవి: {result.match.doshas.join(' · ')}</p>}
    </div>
    <table className="w-full text-sm">
      <caption className="sr-only">అష్టకూట గుణాలు</caption>
      <thead><tr className="border-b text-left"><th scope="col" className="py-1.5">కూటమి</th><th scope="col" className="py-1.5 text-right">గుణాలు</th></tr></thead>
      <tbody>
        {result.match.kootas.map(koota => <tr key={koota.name} className="border-b last:border-0">
          <td className="py-1.5">{koota.name}</td><td className="py-1.5 text-right font-bold">{koota.score} / {koota.max}</td>
        </tr>)}
      </tbody>
    </table>
    <p className="text-pretty text-xs leading-relaxed text-muted-foreground">దృక్ సిద్ధాంతం · లాహిరి అయనాంశం · బృహత్ పరాశర హోరా శాస్త్రం ప్రకారం. తుది నిర్ణయానికి ముందు పెద్దలు / పురోహితుల సలహా తీసుకోండి.</p>
  </section>;
}
