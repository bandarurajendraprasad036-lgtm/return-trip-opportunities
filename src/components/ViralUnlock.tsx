import { useEffect, useId, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { LockKeyhole, Plus, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { sharePosterWithText, useCompetitionPromo } from '@/lib/competition-promo';
import { useMe } from '@/lib/session';
import { EXTRA_ROUND, FIRST_ROUND, VIRAL_HEADING, VIRAL_SHARE_TEXT, boxProblems, cleanMobile, needMoreMessage, type ViralSubmitResult } from '@/lib/viral-referral';

type ContactsManager = { select: (props: string[], options?: { multiple?: boolean }) => Promise<{ tel?: string[] }[]> };
function contactsApi(): ContactsManager | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { contacts?: ContactsManager };
  return nav.contacts && typeof nav.contacts.select === 'function' ? nav.contacts : null;
}

/** New numbers get the owner's WhatsApp invite from the server, a few per request. */
async function sendInvites() {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) return 0;
  let sent = 0;
  for (let round = 0; round < 4; round++) {
    const response = await fetch('/api/send-whatsapp', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ type: 'viral_invites' }) });
    if (!response.ok) break;
    const body = await response.json().catch(() => null) as { sent?: number; more?: boolean } | null;
    sent += body?.sent ?? 0;
    if (!body?.more) break;
  }
  return sent;
}

/**
 * The 3 numbers stay locked until the member refers 10 numbers (and 3 new ones when some are already with us).
 * The database checks and saves the numbers; only then does it return the real phone numbers.
 */
export function ViralUnlock({ onUnlocked }: { onUnlocked: () => void }) {
  const id = useId();
  const { data: me } = useMe();
  const { data: promo } = useCompetitionPromo();
  const [stage, setStage] = useState<'first' | 'extra'>('first');
  const [values, setValues] = useState<string[]>(() => Array(FIRST_ROUND).fill(''));
  const [extraNote, setExtraNote] = useState('');
  const [badNumbers, setBadNumbers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [canPick, setCanPick] = useState(false);
  useEffect(() => { setCanPick(contactsApi() !== null); }, []);
  useEffect(() => {
    if (!me) return;
    void supabase.rpc('my_viral_referral_status').then(({ data }) => {
      const status = data as { stage?: number } | null;
      if (status?.stage === 1) { setStage('extra'); setValues(Array(EXTRA_ROUND).fill('')); setExtraNote(needMoreMessage(EXTRA_ROUND)); }
    });
  }, [me]);

  if (!me) return <div className="flex flex-col gap-2 rounded-lg border border-gold p-3">
    <p className="flex items-center gap-2 font-bold"><LockKeyhole aria-hidden="true" className="size-5 shrink-0 text-gold" />పై 3 నంబర్లు లాక్ అయి ఉన్నాయి</p>
    <Button asChild className="min-h-12"><Link to="/auth">లాగిన్ అయ్యి అన్‌లాక్ చేయండి</Link></Button>
  </div>;

  const setBox = (index: number, value: string) => setValues(current => current.map((v, i) => i === index ? value : v));
  const pick = async (index: number) => {
    try {
      const [picked] = await contactsApi()!.select(['tel'], { multiple: false });
      const number = (picked?.tel ?? []).map(cleanMobile).find(Boolean);
      if (number) setBox(index, number); else if (picked) toast.error('ఈ కాంటాక్ట్‌లో సరైన 10 అంకెల మొబైల్ నంబర్ లేదు');
    } catch { /* closed the picker */ }
  };
  const share = () => void sharePosterWithText(VIRAL_SHARE_TEXT, promo?.shareImage ?? null);

  const check = boxProblems(values);
  const submit = async () => {
    if (!check.ready) { toast.error(check.duplicate ? 'ఒకే నంబర్ రెండు సార్లు ఇచ్చారు' : `అన్ని ${values.length} బాక్సుల్లో సరైన 10 అంకెల నంబర్లు ఇవ్వండి`); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc('submit_viral_referrals', { _mobiles: check.clean });
    if (error) { setBusy(false); toast.error('నంబర్లు సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి.'); return; }
    const result = data as unknown as ViralSubmitResult;
    if (result.status === 'need_numbers') { setBusy(false); toast.error(`ఇంకా కొత్త నంబర్లు కావాలి (మీ నంబర్, ఇంతకు ముందు ఇచ్చినవి లెక్కలోకి రావు)`); return; }
    if (result.status === 'need_more') {
      setBusy(false); setStage('extra'); setValues(Array(EXTRA_ROUND).fill('')); setBadNumbers([]);
      setExtraNote(needMoreMessage(result.existing));
      return;
    }
    if (result.status === 'still_existing') { setBusy(false); setBadNumbers(result.numbers); toast.error('ఈ నంబర్లు మా దగ్గర ఇప్పటికే ఉన్నాయి — వేరే కొత్త నంబర్లు ఇవ్వండి'); return; }
    const sent = await sendInvites().catch(() => 0);
    setBusy(false);
    toast.success(sent ? `ధన్యవాదాలు! ${sent} మందికి WhatsApp ఆహ్వానం పంపాం. నంబర్లు అన్‌లాక్ అయ్యాయి.` : 'ధన్యవాదాలు! నంబర్లు అన్‌లాక్ అయ్యాయి.');
    onUnlocked();
  };

  return <div role="region" aria-labelledby={`${id}-heading`} className="flex flex-col gap-3 rounded-lg border-2 border-gold p-3">
    <p className="flex items-center gap-2 font-bold"><LockKeyhole aria-hidden="true" className="size-5 shrink-0 text-gold" />పై 3 నంబర్లు & కాల్ బటన్ లాక్ అయి ఉన్నాయి</p>
    <Button type="button" className="min-h-12 gap-2 text-base" onClick={share}><Share2 aria-hidden="true" className="size-5" />WhatsApp స్టేటస్ & గ్రూపులకు షేర్ చేయండి</Button>
    <h3 id={`${id}-heading`} className="text-pretty font-extrabold leading-relaxed text-gold">{VIRAL_HEADING}</h3>
    {stage === 'extra' && <p role="status" className="text-pretty rounded-md bg-muted p-2 font-bold leading-relaxed">{extraNote}</p>}
    <ol className="flex flex-col gap-2">
      {values.map((value, index) => {
        const bad = badNumbers.includes(cleanMobile(value));
        return <li key={`${stage}-${index}`} className="flex items-center gap-2">
          <span aria-hidden="true" className="w-6 shrink-0 text-right font-bold">{index + 1}.</span>
          <Input inputMode="numeric" autoComplete="tel" maxLength={14} value={value} aria-invalid={bad || undefined}
            aria-label={`${stage === 'extra' ? 'కొత్త ' : ''}నంబర్ ${index + 1}`} placeholder="10 అంకెల మొబైల్ నంబర్"
            className={`min-h-11 text-base ${bad ? 'border-destructive' : ''}`} onChange={event => setBox(index, event.target.value)} />
          {canPick && <Button type="button" variant="outline" size="icon" className="size-11 shrink-0" aria-label={`ఫోన్ కాంటాక్ట్స్ నుండి నంబర్ ${index + 1}`} onClick={() => void pick(index)}><Plus aria-hidden="true" className="size-5" /></Button>}
        </li>;
      })}
    </ol>
    {!canPick && <p className="text-sm text-muted-foreground">ఈ ఫోన్‌లో కాంటాక్ట్స్ ఎంపిక లేదు — నంబర్లను నేరుగా టైప్ చేయండి.</p>}
    <Button type="button" className="min-h-12 text-base" disabled={busy} aria-busy={busy} onClick={() => void submit()}>
      {busy ? 'చెక్ చేస్తున్నాం…' : `${values.length} నంబర్లు సబ్మిట్ చేయండి`}
    </Button>
  </div>;
}
