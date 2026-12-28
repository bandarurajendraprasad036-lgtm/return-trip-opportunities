import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BellRing, Loader2, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { indianDay } from '@/lib/daily-devotional';
import { enablePush, deviceSound, pushDeviceId } from '@/lib/firebase-push';
import { registerPushDevice } from '@/lib/push-client';
import { useMe } from '@/lib/session';
import { translateText, useLanguage } from '@/lib/language';

/** Telugu readers get Telugu names; every other language gets the widely known English (Sanskrit) names. */
export function usePanchang(day: string, telugu: boolean) {
  return useQuery({
    queryKey: ['panchang', day, telugu],
    enabled: /^\d{4}-\d{2}-\d{2}$/.test(day),
    staleTime: Infinity,
    queryFn: async () => {
      const { panchangFor, istClock } = await import('@/lib/panchang');
      const p = panchangFor(day);
      // istClock marks a next-day time with the Telugu word for tomorrow; swap it for other languages.
      const clock = (date: Date) => telugu ? istClock(date, day) : istClock(date, day).replace('రేపు', 'Tomorrow');
      return {
        tithi: telugu ? `${p.tithi.paksha} ${p.tithi.name}` : `${p.tithi.pakshaEn} ${p.tithi.en}`,
        tithiEnds: p.tithi.ends ? clock(p.tithi.ends) : null,
        nakshatra: telugu ? p.nakshatra.name : p.nakshatra.en,
        nakshatraEnds: p.nakshatra.ends ? clock(p.nakshatra.ends) : null,
        rashi: telugu ? p.rashi.name : p.rashi.en,
        sunrise: istClock(p.sunrise, day),
      };
    },
  });
}

function Until({ time }: { time: string }) {
  const language = useLanguage();
  return <span className="block text-sm opacity-80" translate="no">{language === 'en' ? `Until ${time}` : `${time} ${translateText('వరకు', language)}`}</span>;
}

/** Today's tithi and nakshatra, a date search, and the 5 AM daily phone notice (only for members who press OK). */
export function PanchangBox() {
  const today = indianDay(new Date());
  const [day, setDay] = useState(today);
  const { data, isPending, isError } = usePanchang(day, useLanguage() === 'te');
  const shown = day.split('-').reverse().join('-');

  return <section aria-labelledby="panchang-title" className="flex flex-col gap-3 rounded-xl border-2 border-gold p-4 text-on-royal">
    <h2 id="panchang-title" className="text-lg font-extrabold text-gold">{day === today ? 'నేటి తిథి & నక్షత్రం' : `${shown} తిథి & నక్షత్రం`}</h2>
    <form role="search" className="flex items-end gap-2" onSubmit={event => event.preventDefault()}>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Label htmlFor="panchang-day" className="text-sm">తేదీ వెతకండి</Label>
        <Input id="panchang-day" type="date" value={day} min="1900-01-01" max="2100-12-31" onChange={event => setDay(event.target.value || today)} className="min-h-11" />
      </div>
      {day !== today && <Button type="button" variant="outline" className="min-h-11" onClick={() => setDay(today)}>ఈరోజు</Button>}
      <Search className="mb-3 size-5 shrink-0 text-gold" aria-hidden="true" />
    </form>
    {isPending ? <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" />లెక్కిస్తున్నాం…</p>
      : isError || !data ? <p className="text-sm">ఈ తేదీకి లెక్కించలేకపోయాం.</p>
      : <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-base leading-relaxed">
          <dt className="font-bold text-gold">తిథి</dt><dd translate="no">{data.tithi}{data.tithiEnds && <Until time={data.tithiEnds} />}</dd>
          <dt className="font-bold text-gold">నక్షత్రం</dt><dd translate="no">{data.nakshatra}{data.nakshatraEnds && <Until time={data.nakshatraEnds} />}</dd>
          <dt className="font-bold text-gold">చంద్ర రాశి</dt><dd translate="no">{data.rashi}</dd>
          <dt className="font-bold text-gold">సూర్యోదయం</dt><dd>{data.sunrise} (మంచిర్యాల)</dd>
        </dl>}
    <DailyPanchangOptIn />
  </section>;
}

function DailyPanchangOptIn() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const { data: on = false } = useQuery({
    queryKey: ['daily-panchang', me?.id],
    enabled: !!me,
    queryFn: async () => {
      const r = await supabase.from('notification_preferences').select('daily_panchang').eq('user_id', me!.id).maybeSingle();
      if (r.error) throw r.error;
      return r.data?.daily_panchang === true;
    },
  });

  const choose = async (next: boolean) => {
    if (!me || busy) return;
    setBusy(true);
    // Permission starts inside the tap; the choice is saved even if the phone says no, the inbox still gets it.
    const push = next ? enablePush() : null;
    const saved = await supabase.from('notification_preferences').upsert({ user_id: me.id, daily_panchang: next }, { onConflict: 'user_id' });
    if (saved.error) { setBusy(false); toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
    const result = push ? await push : null;
    if (result?.status === 'registered' && result.token) await registerPushDevice({ data: { id: pushDeviceId(), token: result.token, sound: deviceSound() } }).catch(() => undefined);
    await qc.invalidateQueries({ queryKey: ['daily-panchang', me.id] });
    setBusy(false);
    if (!next) toast.success('ఉదయం 5:00 తిథి నోటిఫికేషన్ ఆపేశాం');
    else if (result?.status === 'registered') toast.success('సరే! రేపటి నుండి ఉదయం 5:00 కి మీ మొబైల్‌కు తిథి, నక్షత్రం వస్తాయి');
    else toast.info('ఆన్ అయింది. మొబైల్ పైకి రావాలంటే బ్రౌజర్ సెట్టింగ్స్‌లో నోటిఫికేషన్ Allow చేయండి — యాప్ బెల్‌లో మాత్రం ప్రతిరోజూ కనిపిస్తుంది');
  };

  return <div className="flex flex-col gap-3 border-t border-gold pt-3">
    <p className="text-pretty text-sm font-bold leading-relaxed">ప్రతిరోజూ ఉదయం 5:00 గంటలకే నేటి తిథి, నక్షత్రం మీ మొబైల్ స్క్రీన్ పైకి రావాలా? మీరు కింది OK బటన్ నొక్కితే చాలు — డైలీ ఉదయం 5:00 కి మీ మొబైల్‌కు నోటిఫికేషన్ వస్తుంది (OK కొట్టిన వారికి మాత్రమే వస్తుంది).</p>
    {!me ? <Button asChild variant="secondary" className="min-h-12 text-base font-extrabold"><Link to="/auth">OK · ముందు ప్రవేశించండి</Link></Button>
      : on ? <div className="flex flex-col gap-2">
          <p role="status" className="flex items-center gap-2 text-sm font-bold text-gold"><BellRing className="size-5" aria-hidden="true" />ఆన్ అయింది — ప్రతిరోజూ ఉదయం 5:00 కి వస్తుంది</p>
          <Button type="button" variant="ghost" className="min-h-11 self-start" disabled={busy} onClick={() => void choose(false)}>ఆపండి</Button>
        </div>
      : <Button type="button" variant="secondary" className="min-h-12 text-lg font-extrabold" disabled={busy} onClick={() => void choose(true)}>
          {busy ? <Loader2 className="animate-spin" /> : 'OK'}
        </Button>}
  </div>;
}
