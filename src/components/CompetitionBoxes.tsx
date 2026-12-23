import { useEffect, useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { safeJson, safeLocal } from '@/lib/safe-storage';
import { Check, Crown, Send, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { awardDeviceId, awardErrorMessage } from '@/lib/awards';
import {
  BELL_VOTE_NOTICE, COMPETITION_BOARD_QUERY, RING_BELL_EVENT, competitionErrorMessage, useCompetitionBoard, type CompetitionBox,
} from '@/lib/competition-boxes';
import { ShareWhatsAppButton } from '@/components/ShareWhatsAppButton';
import { useMe } from '@/lib/session';
import { VoterLifetimeBanner } from '@/components/OfferBanners';

const needsBell = (error: unknown) => /SIGN_IN_REQUIRED|MOBILE_REQUIRED/.test(typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : '');

/** Every live competition box (IPL first): tap an option to vote; counts and % update live for everyone. */
/** After a vote: tells regular members their lifetime membership is active (providers/vehicle owners are excluded). */
async function announceLifetime() {
  const { data } = await supabase.rpc('my_voter_lifetime');
  const state = data as unknown as { granted: boolean; active: boolean; excluded: boolean } | null;
  if (state?.active) toast.success('🎁 మీ LIFETIME మెంబర్‌షిప్ FREE గా యాక్టివేట్ అయింది!', { duration: 8000 });
  else if (state?.excluded) toast.info('సర్వీస్ ప్రొవైడర్లు & వెహికల్ ఓనర్లకు ఉచిత మెంబర్‌షిప్ వర్తించదు; సాధారణ ప్లాన్ తీసుకోండి.', { duration: 8000 });
}

const PENDING_VOTE_KEY = 'g1-pending-competition-vote';
const PENDING_VOTE_MAX_AGE = 2 * 60 * 60 * 1000;

/** A guest's (or mobile-less member's) tap is kept, then cast automatically once they have joined with a mobile. */
function rememberPendingVote(optionId: string) {
  safeLocal.setItem(PENDING_VOTE_KEY, JSON.stringify({ optionId, at: Date.now() }));
}

function usePendingCompetitionVote() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const phone = me?.profile?.phone ?? '';
  useEffect(() => {
    if (!me?.id || !phone) return;
    const pending = safeJson<{ optionId?: string; at?: number }>(safeLocal.getItem(PENDING_VOTE_KEY), {});
    if (!pending.optionId || !pending.at || Date.now() - pending.at > PENDING_VOTE_MAX_AGE) { safeLocal.removeItem(PENDING_VOTE_KEY); return; }
    const optionId = pending.optionId;
    void supabase.rpc('cast_competition_vote', { _option: optionId, _device: awardDeviceId() }).then(async ({ error }) => {
      if (error && needsBell(error)) return;
      safeLocal.removeItem(PENDING_VOTE_KEY);
      if (error) { if (!/ALREADY_VOTED/.test(error.message)) toast.error(competitionErrorMessage(error, awardErrorMessage)); return; }
      toast.success('✅ మీ ఓటు నమోదైంది!');
      void announceLifetime();
      await qc.invalidateQueries({ queryKey: COMPETITION_BOARD_QUERY });
    });
  }, [me?.id, phone, qc]);
}

export function CompetitionBoxes({ onVoted }: { onVoted?: () => void }) {
  usePendingCompetitionVote();
  const board = useCompetitionBoard();
  if (board.isPending) return <p role="status" className="text-sm">పోటీలు వస్తున్నాయి…</p>;
  if (board.isError) return <p role="alert" className="text-sm">పోటీలు రాలేదు; కొద్దిసేపటి తర్వాత చూడండి.</p>;
  if (!board.data.length) return null;
  return <div className="flex flex-col gap-3">
    <VoterLifetimeBanner />
    {board.data.map((box, index) => <CompetitionBoxCard key={box.id} box={box} rank={index + 1} onVoted={onVoted} />)}
  </div>;
}

function CompetitionBoxCard({ box, rank, onVoted }: { box: CompetitionBox; rank: number; onVoted?: (() => void) | undefined }) {
  const id = useId();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const [busy, setBusy] = useState<string | null>(null);
  const [justVoted, setJustVoted] = useState<string | null>(null);
  const voted = box.my_vote !== null;
  const leader = box.total > 0 ? box.options[0] : undefined;
  const myChoice = box.options.find(option => option.id === box.my_vote)?.label ?? null;

  const vote = async (optionId: string) => {
    if (busy || voted) return;
    if (!me) { rememberPendingVote(optionId); toast.info(BELL_VOTE_NOTICE); window.dispatchEvent(new Event(RING_BELL_EVENT)); return; }
    setBusy(optionId);
    try {
      const { error } = await supabase.rpc('cast_competition_vote', { _option: optionId, _device: awardDeviceId() });
      if (error) {
        if (needsBell(error)) { rememberPendingVote(optionId); toast.info(BELL_VOTE_NOTICE); window.dispatchEvent(new Event(RING_BELL_EVENT)); return; }
        throw error;
      }
      setJustVoted(box.options.find(option => option.id === optionId)?.label ?? '');
      void announceLifetime();
      await qc.invalidateQueries({ queryKey: COMPETITION_BOARD_QUERY });
      onVoted?.();
    } catch (error) {
      toast.error(competitionErrorMessage(error, awardErrorMessage));
    } finally { setBusy(null); }
  };

  return <article aria-labelledby={`${id}-title`} className="flex flex-col gap-2 rounded-xl border-2 border-gold bg-card p-3 text-card-foreground">
    <h3 id={`${id}-title`} className="text-pretty text-lg font-extrabold leading-snug text-gold">
      <span className="sr-only">పోటీ {rank}: </span>{box.title}
    </h3>
    {box.note && <p className="text-pretty text-sm leading-relaxed">{box.note}</p>}
    {box.prize && <p className="flex items-center gap-2 rounded-lg border border-gold px-3 py-2 text-pretty text-base font-extrabold text-gold">
      <Trophy aria-hidden="true" className="size-5 shrink-0" /><span>ప్రైజ్ మనీ: {box.prize}</span>
    </p>}
    <p className="text-sm font-bold" aria-live="polite">
      {leader ? <>ముందంజలో: <span className="text-gold">{leader.label}</span> · {leader.votes} ఓట్లు ({leader.pct}%) · మొత్తం {box.total}</> : 'ఇంకా ఓట్లు లేవు — మొదటి ఓటు మీదే కావచ్చు!'}
    </p>
    <ul className="flex flex-col gap-1.5">
      {box.options.map((option, index) => {
        const mine = box.my_vote === option.id;
        return <li key={option.id}>
          <button type="button" disabled={voted || busy !== null} onClick={() => void vote(option.id)}
            aria-pressed={mine} aria-label={`${option.label}: ${option.votes} ఓట్లు, ${option.pct}%${mine ? ', మీ ఓటు' : voted ? '' : '. ఓటు వేయండి'}`}
            className={`relative flex min-h-12 w-full items-center gap-2 overflow-hidden rounded-lg border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-gold ${mine ? 'border-gold' : 'border-border'} ${voted ? 'cursor-default' : 'hover:border-gold'}`}>
            <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-primary/25 transition-[width] duration-500" style={{ width: `${box.total ? option.pct : 0}%` }} />
            <span className="relative flex min-w-0 flex-1 items-center gap-1.5 font-semibold" translate="no">
              {index === 0 && option.votes > 0 && <Crown aria-hidden="true" className="size-4 shrink-0 text-gold" />}
              <span className="break-words">{option.label}</span>
            </span>
            <span className="relative shrink-0 font-bold tabular-nums">{option.votes} · {option.pct}%</span>
            {mine && <Check aria-hidden="true" className="relative size-4 shrink-0 text-gold" />}
          </button>
        </li>;
      })}
    </ul>
    {!voted && <p className="text-xs text-muted-foreground">మీకు నచ్చినదాన్ని టచ్ చేసి ఓటు వేయండి · 1 మొబైల్ నంబర్ = 1 ఓటు</p>}
    <ShareWhatsAppButton votedFor={myChoice} />
    {box.allow_suggestions && <SuggestOption boxId={box.id} />}
    <Dialog open={justVoted !== null} onOpenChange={open => { if (!open) setJustVoted(null); }}>
      <DialogContent>
        <DialogTitle className="text-pretty text-2xl leading-snug text-gold">మీ ఓటు నమోదైంది!</DialogTitle>
        <DialogDescription className="text-pretty text-base leading-relaxed text-foreground">
          {justVoted ? <>మీరు <strong translate="no">{justVoted}</strong> కి ఓటు వేశారు. </> : null}మీ ఫ్రెండ్స్‌కి షేర్ చేయండి — వాళ్ళు కూడా ఓటు వేస్తే మీ ఫేవరెట్ ఇంకా ముందుకు వెళ్తుంది!
        </DialogDescription>
        <ShareWhatsAppButton votedFor={justVoted || null} onShared={() => setJustVoted(null)} />
        <Button type="button" variant="ghost" className="min-h-11" onClick={() => setJustVoted(null)}>తర్వాత</Button>
      </DialogContent>
    </Dialog>
  </article>;
}

function SuggestOption({ boxId }: { boxId: string }) {
  const id = useId();
  const { data: me } = useMe();
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!me) { toast.info(BELL_VOTE_NOTICE); window.dispatchEvent(new Event(RING_BELL_EVENT)); return; }
    if (label.trim().length < 2) { toast.error('పేరు రాయండి'); return; }
    setBusy(true);
    const { error } = await supabase.rpc('suggest_competition_option', { _box: boxId, _label: label });
    setBusy(false);
    if (error) { toast.error(competitionErrorMessage(error, awardErrorMessage)); return; }
    setLabel('');
    toast.success('మీ సూచన అడ్మిన్‌కు వెళ్లింది; ఆమోదించిన వెంటనే లిస్టులో చేరుతుంది');
  };
  return <form className="flex flex-col gap-1.5 border-t pt-2" onSubmit={event => { event.preventDefault(); void submit(); }}>
    <label htmlFor={`${id}-suggest`} className="text-sm font-bold">మీ పేరు / ఆప్షన్ సూచించండి</label>
    <div className="flex gap-2">
      <Input id={`${id}-suggest`} value={label} maxLength={80} onChange={event => setLabel(event.target.value)} placeholder="ఉదా: మా స్కూల్ పేరు" className="min-h-11 text-base" />
      <Button type="submit" className="min-h-11 shrink-0 gap-1" disabled={busy}><Send aria-hidden="true" />పంపండి</Button>
    </div>
  </form>;
}
