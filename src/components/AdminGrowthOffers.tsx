import { useEffect, useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlarmClock, Check, Copy, Plus, RotateCcw, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { whatsappTextUrl } from '@/lib/competition-promo';
import { DEFAULT_DEC31, DEFAULT_GROWTH, top3Message, useGrowthOffers, useSaveGrowthOffers, type GrowthOffers } from '@/lib/growth-offers';
import { useReferralBoard } from '@/components/ReferralDhamaka';

/** Admin: referral Dhamaka, voter lifetime offer and jobs offer — ON/OFF and texts. */
export function AdminGrowthOffers() {
  const { data } = useGrowthOffers();
  const save = useSaveGrowthOffers();
  const [form, setForm] = useState<GrowthOffers>(data ?? DEFAULT_GROWTH);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setForm(data); }, [data]);

  const persist = async (next: GrowthOffers, message = 'సేవ్ అయింది') => {
    setBusy(true);
    try { await save(next); setForm(next); toast.success(message); }
    catch { toast.error('సేవ్ కాలేదు; మళ్లీ ప్రయత్నించండి'); }
    finally { setBusy(false); }
  };
  const changed = JSON.stringify(form) !== JSON.stringify(data ?? DEFAULT_GROWTH);
  const dec31 = form.dec31 ?? { ...DEFAULT_DEC31 };

  return <div className="flex flex-col gap-4">
    <OfferCard title="రిఫరల్ ధమాకా (హోమ్ పేజీ స్కోర్‌బోర్డ్)" enabled={form.referral.enabled} busy={busy}
      onToggle={enabled => void persist({ ...form, referral: { ...form.referral, enabled } }, enabled ? 'స్కోర్‌బోర్డ్ ON' : 'స్కోర్‌బోర్డ్ OFF')}
      empty={!form.referral.title.trim() && !form.referral.rule.trim() && !form.referral.prizes.some(p => p.trim())}
      onAdd={() => setForm({ ...form, referral: { ...DEFAULT_GROWTH.referral, enabled: form.referral.enabled } })}
      onDelete={() => void persist({ ...form, referral: { enabled: false, title: '', prizes: [], rule: '' } }, 'రిఫరల్ ధమాకా బ్యానర్ డిలీట్ అయింది')}>
      <Field label="టైటిల్" value={form.referral.title} max={200} onChange={title => setForm({ ...form, referral: { ...form.referral, title } })} />
      {form.referral.prizes.map((prize, index) => <div key={index} className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Field label={`ప్రైజ్ ${index + 1}`} value={prize} max={80}
            onChange={value => setForm({ ...form, referral: { ...form.referral, prizes: form.referral.prizes.map((p, i) => (i === index ? value : p)) } })} />
        </div>
        <Button type="button" size="icon" variant="ghost" className="size-11 shrink-0 text-destructive" aria-label={`ప్రైజ్ ${index + 1} డిలీట్`}
          onClick={() => setForm({ ...form, referral: { ...form.referral, prizes: form.referral.prizes.filter((_, i) => i !== index) } })}><Trash2 aria-hidden="true" /></Button>
      </div>)}
      {form.referral.prizes.length < 5 && <Button type="button" variant="outline" size="sm" className="min-h-11 gap-1 self-start"
        onClick={() => setForm({ ...form, referral: { ...form.referral, prizes: [...form.referral.prizes, ''] } })}><Plus aria-hidden="true" />ప్రైజ్ యాడ్ చేయండి</Button>}
      <Field label="నిబంధన" value={form.referral.rule} max={600} rows={4} onChange={rule => setForm({ ...form, referral: { ...form.referral, rule } })} />
      <Top3Broadcast title={form.referral.title} />
    </OfferCard>

    <OfferCard title="గంట కింద టాప్ 3 లైవ్ టిక్కర్ & రోజువారీ పాప్-అప్" enabled={form.ticker?.enabled !== false} busy={busy}
      onToggle={enabled => void persist({ ...form, ticker: { enabled } }, enabled ? 'టిక్కర్ ON' : 'టిక్కర్ OFF')}>
      <p className="text-xs leading-relaxed text-muted-foreground">స్కోర్‌బోర్డ్ ON గా ఉన్నప్పుడు మాత్రమే కనిపిస్తుంది.</p>
    </OfferCard>

    <OfferCard title="ఓటర్లకు LIFETIME మెంబర్‌షిప్ FREE" enabled={form.voterLifetime.enabled} busy={busy}
      onToggle={enabled => void persist({ ...form, voterLifetime: { ...form.voterLifetime, enabled } }, enabled ? 'ఆఫర్ ON — ఓటు వేసినవారికి ఉచితం' : 'ఆఫర్ OFF — కొత్త ఓటర్లకు ఇవ్వబడదు')}>
      <p className="text-xs leading-relaxed text-muted-foreground">OFF చేస్తే కొత్త ఓటర్లకు ఇవ్వబడదు; ఇప్పటికే పొందినవారి మెంబర్‌షిప్ కొనసాగుతుంది. సర్వీస్ ప్రొవైడర్లు & వెహికల్ ఓనర్లకు ఎప్పుడూ వర్తించదు.</p>
      <Field label="బ్యానర్ మ్యాటర్" value={form.voterLifetime.text} max={400} rows={3} onChange={text => setForm({ ...form, voterLifetime: { ...form.voterLifetime, text } })} />
    </OfferCard>

    <OfferCard title="డిసెంబర్ 31st ఆఫర్ (హోమ్ పేజీ)" enabled={dec31.enabled} busy={busy}
      onToggle={enabled => void persist({ ...form, dec31: { ...dec31, enabled } }, enabled ? 'డిసెంబర్ 31 ఆఫర్ ON — హోమ్ పేజీలో కనిపిస్తుంది' : 'డిసెంబర్ 31 ఆఫర్ OFF')}
      empty={!dec31.title.trim() && !dec31.lines.some(line => line.trim())}
      onAdd={() => setForm({ ...form, dec31: { ...DEFAULT_DEC31, enabled: dec31.enabled } })}
      onDelete={() => void persist({ ...form, dec31: { enabled: false, title: '', lines: [], button: '' } }, 'డిసెంబర్ 31 ఆఫర్ డిలీట్ అయింది')}>
      <Field label="టైటిల్" value={dec31.title} max={120} onChange={title => setForm({ ...form, dec31: { ...dec31, title } })} />
      {dec31.lines.map((line, index) => <div key={index} className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Field label={`పాయింట్ ${index + 1}`} value={line} max={400} rows={3}
            onChange={value => setForm({ ...form, dec31: { ...dec31, lines: dec31.lines.map((l, i) => (i === index ? value : l)) } })} />
        </div>
        <Button type="button" size="icon" variant="ghost" className="size-11 shrink-0 text-destructive" aria-label={`పాయింట్ ${index + 1} డిలీట్`}
          onClick={() => setForm({ ...form, dec31: { ...dec31, lines: dec31.lines.filter((_, i) => i !== index) } })}><Trash2 aria-hidden="true" /></Button>
      </div>)}
      {dec31.lines.length < 5 && <Button type="button" variant="outline" size="sm" className="min-h-11 gap-1 self-start"
        onClick={() => setForm({ ...form, dec31: { ...dec31, lines: [...dec31.lines, ''] } })}><Plus aria-hidden="true" />పాయింట్ యాడ్ చేయండి</Button>}
      <Field label="బటన్ పేరు" value={dec31.button} max={60} onChange={button => setForm({ ...form, dec31: { ...dec31, button } })} />
    </OfferCard>

    <OfferCard title="షాప్ & కంపెనీ యజమానులకు సువర్ణ అవకాశం (జాబ్స్ బ్యానర్)" enabled={form.jobs.enabled} busy={busy}
      onToggle={enabled => void persist({ ...form, jobs: { ...form.jobs, enabled } }, enabled ? 'జాబ్స్ బ్యానర్ ON' : 'జాబ్స్ బ్యానర్ OFF')}
      empty={!form.jobs.text.trim()}
      onAdd={() => setForm({ ...form, jobs: { ...form.jobs, text: DEFAULT_GROWTH.jobs.text } })}
      onDelete={() => void persist({ ...form, jobs: { enabled: false, text: '' } }, 'సువర్ణ అవకాశం బ్యానర్ డిలీట్ అయింది')}>
      <p className="text-xs leading-relaxed text-muted-foreground">యజమానులకు జాయిన్ అయిన 6 నెలల్లో 3 జాబ్ ప్రకటనలు ఉచితం; ఉద్యోగార్థుల పోస్ట్ & అప్లై ఉచితం.</p>
      <Field label="బ్యానర్ మ్యాటర్" value={form.jobs.text} max={1200} rows={6} onChange={text => setForm({ ...form, jobs: { ...form.jobs, text } })} />
    </OfferCard>

    <div className="flex flex-wrap gap-2">
      <Button type="button" className="min-h-11" disabled={busy || !changed}
        onClick={() => void persist({ ...form, referral: { ...form.referral, prizes: form.referral.prizes.map(p => p.trim()).filter(Boolean) }, dec31: { ...dec31, lines: dec31.lines.map(l => l.trim()).filter(Boolean) } })}>
        {busy ? 'సేవ్ చేస్తున్నాం…' : changed ? 'మ్యాటర్ సేవ్ (Save)' : <><Check aria-hidden="true" />సేవ్ అయింది (Saved)</>}
      </Button>
      <Button type="button" variant="ghost" className="min-h-11 gap-1" disabled={busy}
        onClick={() => void persist({ ...form, referral: { ...DEFAULT_GROWTH.referral, enabled: form.referral.enabled }, voterLifetime: { ...DEFAULT_GROWTH.voterLifetime, enabled: form.voterLifetime.enabled }, jobs: { ...DEFAULT_GROWTH.jobs, enabled: form.jobs.enabled }, dec31: { ...DEFAULT_DEC31, enabled: dec31.enabled } }, 'అసలు మ్యాటర్ తిరిగి పెట్టాం')}>
        <RotateCcw aria-hidden="true" />అసలు మ్యాటర్
      </Button>
    </div>
  </div>;
}

function OfferCard({ title, enabled, busy, onToggle, empty, onAdd, onDelete, children }: {
  title: string; enabled: boolean; busy: boolean; onToggle: (on: boolean) => void;
  empty?: boolean; onAdd?: () => void; onDelete?: () => void; children: React.ReactNode;
}) {
  const id = useId();
  return <section aria-labelledby={`${id}-title`} className="flex flex-col gap-2 rounded-xl border bg-card p-3">
    <div className="flex items-center justify-between gap-2">
      <h3 id={`${id}-title`} className="font-bold text-gold">{title}</h3>
      <span className="flex items-center gap-2 text-sm font-bold">{enabled ? 'ON' : 'OFF'}
        <Switch aria-label={`${title} ON/OFF`} checked={enabled} disabled={busy || (empty && !enabled)} onCheckedChange={onToggle} />
      </span>
    </div>
    {empty && onAdd
      ? <div className="flex flex-col gap-2 rounded-lg border border-dashed p-3">
        <p className="text-sm text-muted-foreground">ఈ బ్యానర్ డిలీట్ అయింది. మళ్ళీ పెట్టాలంటే యాడ్ నొక్కి, మ్యాటర్ సేవ్ చేసి ON చేయండి.</p>
        <Button type="button" variant="outline" className="min-h-11 gap-1 self-start" onClick={onAdd}><Plus aria-hidden="true" />యాడ్ (Add)</Button>
      </div>
      : <>
        {children}
        {onDelete && <Button type="button" variant="outline" className="min-h-11 gap-1 self-start text-destructive" disabled={busy}
          onClick={() => { if (window.confirm(`${title} డిలీట్ చేయాలా?`)) onDelete(); }}><Trash2 aria-hidden="true" />డిలీట్ (Delete)</Button>}
      </>}
  </section>;
}

function Field({ label, value, max, rows, onChange }: { label: string; value: string; max: number; rows?: number; onChange: (value: string) => void }) {
  const id = useId();
  return <div className="flex flex-col gap-1">
    <Label htmlFor={id}>{label}</Label>
    {rows ? <Textarea id={id} rows={rows} maxLength={max} value={value} onChange={event => onChange(event.target.value)} className="text-base leading-relaxed" />
      : <Input id={id} maxLength={max} value={value} onChange={event => onChange(event.target.value)} className="min-h-11 text-base" />}
  </div>;
}

/** Today's top 3 as a ready message: opens WhatsApp to pick a broadcast list / group, or copy it. */
function Top3Broadcast({ title }: { title: string }) {
  const board = useReferralBoard();
  const message = top3Message(board.data?.rows ?? [], title);
  const copy = async () => {
    try { await navigator.clipboard.writeText(message); toast.success('మెసేజ్ కాపీ అయింది'); } catch { toast.error('కాపీ కాలేదు'); }
  };
  return <div className="flex flex-col gap-2 rounded-lg border p-2">
    <p className="text-sm font-bold">టాప్ 3 WhatsApp బ్రాడ్‌కాస్ట్</p>
    {message ? <>
      <pre className="whitespace-pre-wrap break-words rounded bg-muted p-2 font-sans text-sm leading-relaxed text-muted-foreground">{message}</pre>
      <div className="grid grid-cols-2 gap-2">
        <Button asChild className="min-h-11 gap-1"><a href={whatsappTextUrl(message)} target="_blank" rel="noopener noreferrer"><Send aria-hidden="true" />WhatsApp లో పంపండి<span className="sr-only"> (కొత్త ట్యాబ్‌లో)</span></a></Button>
        <Button type="button" variant="outline" className="min-h-11 gap-1" onClick={() => void copy()}><Copy aria-hidden="true" />కాపీ</Button>
      </div>
      <p className="text-xs text-muted-foreground">WhatsApp తెరుచుకున్న తర్వాత మీ బ్రాడ్‌కాస్ట్ లిస్ట్ / గ్రూప్ ఎంచుకుని పంపండి. సైట్‌లో బెల్ నోటిఫికేషన్ ప్రతిరోజూ ఉదయం ఆటోమేటిక్‌గా వెళ్తుంది.</p>
    </> : <p className="text-sm text-muted-foreground">ఇంకా రిఫరల్స్ లేవు — మొదటి రిఫరల్ వచ్చిన వెంటనే ఇక్కడ మెసేజ్ వస్తుంది.</p>}
  </div>;
}

type Anniversary = { user_id: string; full_name: string; phone: string; joined_at: string; seeker_posts: number; charge: boolean | null; decided_at: string | null };
const ANNIVERSARY_QUERY = ['admin-job-seeker-anniversaries'] as const;

function useAnniversaries() {
  return useQuery({
    queryKey: ANNIVERSARY_QUERY,
    refetchInterval: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_job_seeker_anniversaries');
      if (error) throw error;
      return (data ?? []) as Anniversary[];
    },
  });
}

/** Admin alert at the top of the dashboard while any job seeker's first year is complete without a decision. */
export function AdminJobSeekerAlert() {
  const { data = [] } = useAnniversaries();
  const pending = data.filter(row => row.charge === null).length;
  if (!pending) return null;
  return <section role="alert" aria-label="ఉద్యోగార్థుల 1 సంవత్సరం అలర్ట్" className="flex flex-col gap-2 rounded-xl border-2 border-gold bg-card p-3 text-card-foreground">
    <p className="flex items-start gap-2 text-sm font-bold">
      <AlarmClock aria-hidden="true" className="size-5 shrink-0 text-gold" />
      <span>⏰ {pending} మంది జాయిన్ అయి 1 సంవత్సరం పూర్తయింది — ఇకపై వీరి జాబ్ పోస్టులు/అప్లికేషన్లకు ఛార్జీలు వసూలు చేయాలా లేదా ఫ్రీగా ఉంచాలా?</span>
    </p>
    <AdminJobSeekerAnniversaries />
  </section>;
}

export function AdminJobSeekerAnniversaries() {
  const qc = useQueryClient();
  const list = useAnniversaries();
  const [busy, setBusy] = useState<string | null>(null);
  const decide = async (user: string, charge: boolean) => {
    setBusy(user);
    const { error } = await supabase.rpc('admin_set_job_seeker_billing', { _user: user, _charge: charge });
    setBusy(null);
    if (error) { toast.error('సేవ్ కాలేదు'); return; }
    toast.success(charge ? 'ఛార్జీలు ON — ఇకపై వీరికి ప్లాన్ అవసరం' : 'ఫ్రీగా కొనసాగుతుంది');
    await qc.invalidateQueries({ queryKey: ANNIVERSARY_QUERY });
  };
  return <div id="job-seeker-anniversaries" className="flex flex-col gap-2">
    <p className="text-sm leading-relaxed text-muted-foreground">ఉద్యోగార్థులు జాయిన్ అయి 1 సంవత్సరం పూర్తయిన తర్వాత ఇక్కడ కనిపిస్తారు. నిర్ణయం తీసుకునే వరకు వారికి ఫ్రీగానే కొనసాగుతుంది.</p>
    {list.isPending ? <p role="status">చూస్తున్నాం…</p>
      : list.isError ? <p role="alert">జాబితా రాలేదు</p>
      : !list.data.length ? <p className="rounded-lg border border-dashed p-3 text-sm">ఇంకా ఎవరూ 1 సంవత్సరం పూర్తి చేయలేదు.</p>
      : <ul className="flex flex-col gap-2">{list.data.map(row => <li key={row.user_id} className={`flex items-center gap-3 rounded-lg border p-2 ${row.charge === null ? 'border-gold' : ''}`}>
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="break-words font-bold" translate="no">{row.full_name}</p>
            <p className="text-xs text-muted-foreground" translate="no">{row.phone ? `+91 ${row.phone} · ` : ''}జాయిన్: {new Date(row.joined_at).toLocaleDateString('te-IN')} · పోస్టులు: {row.seeker_posts}</p>
            <p className="text-xs font-bold">{row.charge === null ? '⏰ నిర్ణయం పెండింగ్' : row.charge ? 'ఛార్జీలు వసూలు' : 'ఫ్రీ'}</p>
          </div>
          <span className="flex shrink-0 items-center gap-2 text-xs font-bold">ఛార్జీ
            <Switch aria-label={`${row.full_name}: ఛార్జీలు వసూలు చేయాలా`} checked={row.charge === true} disabled={busy === row.user_id}
              onCheckedChange={charge => void decide(row.user_id, charge)} />
          </span>
        </li>)}</ul>}
  </div>;
}
