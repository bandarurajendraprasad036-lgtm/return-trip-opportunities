import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { UserRound, Vote } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { AWARD_STATES, awardDeviceId, awardErrorMessage, type AwardBoardScope, type AwardCategory, type AwardState } from '@/lib/awards';
import { categoryLabel, useAwardCategories } from '@/lib/use-award-categories';
import { MyPhoneVerification } from '@/components/MyPhoneVerification';
import { LoginChoices } from '@/components/LoginChoices';
import { useNavigate } from '@tanstack/react-router';
import { getAwardBoard } from '@/lib/awards.functions';
import { AwardProfileDialog } from '@/components/AwardProfileDialog';

const PLACE_LABEL = ['1st', '2nd', '3rd'];

export function AwardCategoryDialog({ category, initialState, onOpenChange, onJoin }: {
  category: AwardCategory; initialState: AwardState; onOpenChange: (open: boolean) => void; onJoin: () => void;
}) {
  const [scope, setScope] = useState<AwardBoardScope>(initialState);
  const [profile, setProfile] = useState<string | null>(null);
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: categories } = useAwardCategories();
  const [needsVerify, setNeedsVerify] = useState<string | null>(null);
  // Keeps the login form on screen until it finishes (a Google account may still be asked for its number).
  const [loggingIn, setLoggingIn] = useState(false);
  const myVote = useQuery({
    queryKey: ['award-my-vote', category, me?.id],
    enabled: !!me,
    queryFn: async () => {
      const { data } = await supabase.from('award_votes').select('nominee_id').eq('category', category).maybeSingle();
      return data?.nominee_id ?? null;
    },
  });
  const board = useQuery({
    queryKey: ['award-board', category, scope, me?.id ?? 'guest'],
    queryFn: () => getAwardBoard({ data: { category, state: scope } }),
    refetchInterval: 30_000,
  });
  const vote = useMutation({
    mutationFn: async (nominee: string) => {
      // Read the session directly: right after logging in inside this dialog, `me` is still from the previous render.
      if (!(await supabase.auth.getSession()).data.session) throw new Error('SIGN_IN_REQUIRED');
      const { error } = await supabase.rpc('cast_award_vote', { _nominee: nominee, _device: awardDeviceId() });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success('✅ మీ ఓటు నమోదు అయింది! ఇప్పుడు మీ వివరాలు ఇవ్వండి', { duration: 6000 });
      await Promise.all(['award-board', 'award-leaders', 'award-overall-leader', 'award-voters'].map(key => qc.invalidateQueries({ queryKey: [key] })));
      onOpenChange(false);
      await navigate({ to: '/dashboard', hash: 'account-profile' });
    },
    onError: (error, nominee) => {
      const text = error instanceof Error ? error.message : String((error as { message?: unknown })?.message ?? '');
      // Not yet verified: verify right here with the SMS code, then the same vote is retried.
      if (text.includes('MOBILE_NOT_VERIFIED') || text.includes('MOBILE_REQUIRED') || text.includes('SIGN_IN_REQUIRED')) { if (!me) setLoggingIn(true); setNeedsVerify(nominee); return; }
      toast.error(awardErrorMessage(error));
    },
  });

  const label = categoryLabel(categories, category);
  const rows = board.data?.rows ?? [];
  return <>
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="top-2 max-h-[min(90svh,calc(var(--keyboard-safe-height,100svh)-1rem))] translate-y-0 overflow-y-auto overscroll-contain pb-40 sm:top-[50%] sm:translate-y-[-50%]">
        <DialogTitle translate="no">{label}</DialogTitle>
        <DialogDescription>1st, 2nd, 3rd స్థానాలు మరియు టాప్ 20 · పేరు టచ్ చేస్తే పూర్తి ప్రొఫైల్</DialogDescription>
        <div role="tablist" aria-label="రాష్ట్రం" className="grid grid-cols-4 gap-1.5">
          {([{ key: 'ALL', label: 'అన్నీ' }, ...AWARD_STATES] as const).map(s => <Button key={s.key} type="button" role="tab" aria-selected={scope === s.key}
            variant={scope === s.key ? 'default' : 'outline'} className="h-auto min-h-10 whitespace-normal px-1 text-xs" onClick={() => setScope(s.key)}>{s.label}</Button>)}
        </div>

        {needsVerify && <div className="flex flex-col gap-2 rounded-lg border-2 border-gold p-3">
          <p className="font-bold text-gold">మీకు నచ్చిన విజేతకు ఓటు వేయండి</p>
          <p className="text-sm">ముందుగా మీ మొబైల్ నంబర్‌ను SMS కోడ్‌తో ధృవీకరించండి. తర్వాత మీ ఓటు వెంటనే నమోదవుతుంది.</p>
          {me && !loggingIn ? <MyPhoneVerification purpose="vote" onDone={() => { const nominee = needsVerify; setNeedsVerify(null); vote.mutate(nominee); }} />
            : <LoginChoices purpose="vote" onDone={method => {
              setLoggingIn(false);
              // SMS login verified the number, so the vote goes in now; a Google login continues to the SMS check above.
              if (method === 'phone') { const nominee = needsVerify; setNeedsVerify(null); vote.mutate(nominee); }
            }} />}
        </div>}

        {board.data?.me && <p className="rounded-lg border-2 border-gold p-3 text-base font-bold">
          మీ ర్యాంక్: #{board.data.me.rank} / {board.data.total} · పాయింట్లు {board.data.me.score} (ఓట్లు {board.data.me.votes} + రిఫరల్స్ {board.data.me.referrals})
        </p>}

        {board.isPending ? <p role="status">లీడర్‌బోర్డ్ చూస్తున్నాం…</p>
          : board.isError ? <p role="alert">లీడర్‌బోర్డ్ తెరుచుకోలేదు. <Button variant="link" className="px-1" onClick={() => void board.refetch()}>మళ్లీ</Button></p>
          : rows.length === 0 ? <p>ఈ కేటగిరీలో ఇంకా ఎవరూ చేరలేదు. మొదట మీరే చేరండి!</p>
          : <ol className="flex flex-col gap-2" aria-label="టాప్ 20">
            {rows.map(row => <li key={row.user_id} className={`flex items-center gap-2 rounded-lg border p-2 ${row.rank <= 3 ? 'border-2 border-gold' : 'border-gold/40'}`}>
              <span className="w-9 shrink-0 text-center text-sm font-extrabold">{PLACE_LABEL[row.rank - 1] ?? `#${row.rank}`}</span>
              <button type="button" onClick={() => setProfile(row.user_id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                {row.photo ? <img src={row.photo} alt="" className="size-11 shrink-0 rounded-full object-cover" width={44} height={44} />
                  : <span className="grid size-11 shrink-0 place-items-center rounded-full border border-gold"><UserRound className="size-5" aria-hidden="true" /></span>}
                <span className="min-w-0">
                  <span className="block truncate font-bold underline-offset-2 hover:underline">{row.name}</span>
                  <span className="block truncate text-xs">{[row.profession, row.town].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
              <span className="shrink-0 text-right text-sm font-bold">{row.score}<span className="block text-[11px] font-normal">పాయింట్లు</span></span>
              <Button type="button" size="sm" variant={myVote.data === row.user_id ? 'default' : 'outline'} className="shrink-0 gap-1 px-2"
                disabled={vote.isPending || !!myVote.data || row.user_id === me?.id} aria-label={`${row.name} కు ఓటు వేయండి`}
                onClick={() => vote.mutate(row.user_id)}>
                <Vote className="size-4" aria-hidden="true" />{myVote.data === row.user_id ? 'మీ ఓటు' : 'Vote'}
              </Button>
            </li>)}
          </ol>}
        {board.data && board.data.total > 20 && <p className="text-sm">మొత్తం {board.data.total} మంది పోటీలో ఉన్నారు.</p>}
        {myVote.data && <p className="text-sm">ఈ కేటగిరీలో మీరు ఓటు వేశారు (1 మొబైల్ నంబర్ = ఒక్కో కేటగిరీకి 1 ఓటు).</p>}
        <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" onClick={onJoin}>నేను కూడా ఈ పోటీలో చేరతాను</Button>
      </DialogContent>
    </Dialog>
    {profile && <AwardProfileDialog userId={profile} onOpenChange={open => { if (!open) setProfile(null); }} />}
  </>;
}
