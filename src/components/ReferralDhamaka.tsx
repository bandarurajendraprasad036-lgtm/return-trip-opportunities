import { useId, useState } from 'react';
import { shareMyCard } from '@/lib/share-card';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Copy, Share2, Trophy, UserRoundPen } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { referralLink } from '@/lib/account-program';
import { REFERRAL_MINIMUM, useGrowthOffers, type BoardRow } from '@/lib/growth-offers';
import { getReferralDhamaka } from '@/lib/referral-dhamaka.functions';
import { useMe } from '@/lib/session';

export const REFERRAL_BOARD_QUERY = ['referral-dhamaka'] as const;

/** Live top 10 for everyone (refreshes every 20 seconds). */
export function useReferralBoard(enabled = true) {
  return useQuery({ queryKey: REFERRAL_BOARD_QUERY, enabled, refetchInterval: 20_000, queryFn: () => getReferralDhamaka() });
}

type Standing = { code: string | null; count: number; rank: number | null };

export function ReferralDhamaka() {
  const id = useId();
  const { data: offers } = useGrowthOffers();
  const on = offers?.referral.enabled ?? false;
  const board = useReferralBoard(on);
  if (!on || !offers) return null;
  const { title, prizes, rule } = offers.referral;
  const rows = board.data?.rows ?? [];

  return <section id="referral-dhamaka" aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-xl border-2 border-gold bg-card p-3 text-card-foreground">
    <h2 id={`${id}-title`} className="flex items-start gap-2 text-pretty text-xl font-extrabold leading-snug text-gold">
      <Trophy aria-hidden="true" className="mt-1 size-5 shrink-0" />{title}
    </h2>
    {prizes.length > 0 && <ul aria-label="ప్రైజ్ వివరాలు" className="flex flex-wrap gap-2">
      {prizes.map(prize => <li key={prize} className="rounded-full border border-gold px-3 py-1 text-sm font-bold">{prize}</li>)}
    </ul>}
    {rule && <p className="text-pretty text-sm leading-relaxed">{rule}</p>}
    <MyStanding />
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-base font-bold">లైవ్ స్కోర్‌బోర్డ్ · Top 10</h3>
      <span className="text-xs text-muted-foreground" aria-live="polite">{board.isFetching ? 'అప్‌డేట్ అవుతోంది…' : `పాల్గొంటున్నవారు: ${board.data?.participants ?? 0}`}</span>
    </div>
    {board.isPending ? <p role="status" className="text-sm">స్కోర్‌బోర్డ్ వస్తోంది…</p>
      : board.isError ? <p role="alert" className="text-sm">స్కోర్‌బోర్డ్ రాలేదు; కొద్దిసేపటి తర్వాత చూడండి.</p>
      : rows.length === 0 ? <p className="rounded-lg border border-dashed p-3 text-sm">ఇంకా ఎవరూ లేరు — మీ లింక్ షేర్ చేసి మొదటి స్థానం మీదే చేసుకోండి!</p>
      : <ol className="flex flex-col gap-2">{rows.map(row => <BoardItem key={row.rank} row={row} />)}</ol>}
  </section>;
}

function BoardItem({ row }: { row: BoardRow }) {
  const top = row.rank <= 3;
  const initials = row.name.trim().slice(0, 1).toUpperCase() || '?';
  return <li className={`flex items-center gap-3 rounded-lg border p-2 ${top ? 'border-gold' : ''}`}>
    <span className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-extrabold ${top ? 'bg-primary text-primary-foreground' : 'border'}`} aria-label={`స్థానం ${row.rank}`}>{row.rank}</span>
    {row.photo
      ? <img src={row.photo} alt="" width={48} height={48} loading="lazy" className="size-12 shrink-0 rounded-full border object-cover" />
      : <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full border text-lg font-bold">{initials}</span>}
    <div className="flex min-w-0 flex-1 flex-col">
      <p className="break-words font-bold leading-snug" translate="no">{row.name}</p>
      {row.place && <p className="break-words text-sm leading-snug text-muted-foreground" translate="no">{row.place}</p>}
      {row.mobile_last4 && <p className="text-xs tabular-nums text-muted-foreground" translate="no">మొబైల్: ******{row.mobile_last4}</p>}
    </div>
    <div className="flex shrink-0 flex-col items-end">
      <span className="text-xl font-extrabold tabular-nums text-gold">{row.count}</span>
      <span className="text-xs">రిఫరల్స్</span>
      {row.count >= REFERRAL_MINIMUM && <span className="text-xs font-bold text-gold">అర్హత ✓</span>}
    </div>
  </li>;
}

function MyStanding() {
  const { data: me } = useMe();
  const [sharing, setSharing] = useState(false);
  const standing = useQuery({
    queryKey: ['my-referral-standing', me?.id],
    enabled: !!me,
    refetchInterval: 20_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_referral_standing');
      if (error) throw error;
      return data as unknown as Standing;
    },
  });
  if (!me) return <p className="rounded-lg border p-3 text-sm leading-relaxed">పాల్గొనడానికి పైన గంట కొట్టి లాగిన్ అవ్వండి — మీ రిఫరల్ లింక్ వెంటనే వస్తుంది.</p>;
  const code = standing.data?.code ?? me.profile?.referral_code ?? '';
  const count = standing.data?.count ?? 0;
  const link = code ? referralLink(code) : '';
  const message = `🏆 గాయత్రి వన్ (Return Connect) లో నాతో జాయిన్ అవ్వండి! మీ ఊరిలో రిటర్న్ వాహనాలు, ప్లంబర్, ఎలక్ట్రీషియన్ & స్థానిక ఉద్యోగాల సమాచారం ఒక్క క్లిక్‌తో.\n👉 ${link}`;
  const missingProfile = !me.profile?.photo_path || !me.profile?.public_place;
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); toast.success('లింక్ కాపీ అయింది'); } catch { toast.error('కాపీ కాలేదు'); }
  };
  // Shares one picture: Gayatri One artwork + the member's photo + their referral code and QR.
  const share = async () => {
    setSharing(true);
    try { await shareMyCard(message, { code, name: me.profile?.full_name, photoPath: me.profile?.photo_path }); }
    finally { setSharing(false); }
  };
  return <div className="flex flex-col gap-2 rounded-lg border p-3">
    <p className="text-sm font-bold">
      మీ రిఫరల్స్: <span className="text-lg tabular-nums text-gold">{count}</span> / {REFERRAL_MINIMUM}
      {standing.data?.rank ? <> · మీ స్థానం: <span className="tabular-nums">{standing.data.rank}</span></> : null}
    </p>
    <Progress value={Math.min(100, (count / REFERRAL_MINIMUM) * 100)} aria-label={`${REFERRAL_MINIMUM} లో ${count} రిఫరల్స్`} />
    {link && <div className="grid grid-cols-2 gap-2">
      <Button type="button" className="min-h-11 gap-1" disabled={sharing} aria-busy={sharing} onClick={() => void share()}><Share2 aria-hidden="true" />{sharing ? 'చిత్రం సిద్ధం…' : 'WhatsApp షేర్'}</Button>
      <Button type="button" variant="outline" className="min-h-11 gap-1" onClick={() => void copy()}><Copy aria-hidden="true" />లింక్ కాపీ</Button>
    </div>}
    {missingProfile && <Button asChild variant="ghost" className="h-auto min-h-11 justify-start gap-2 whitespace-normal text-left">
      <Link to="/dashboard" hash="account-profile"><UserRoundPen aria-hidden="true" className="shrink-0" />స్కోర్‌బోర్డ్‌లో కనిపించడానికి మీ ఫోటో & కాలేజీ / షాపు / ఊరి పేరు ఇవ్వండి</Link>
    </Button>}
  </div>;
}
