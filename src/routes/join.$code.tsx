import { useEffect, useRef, useState } from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Brand } from '@/components/Brand';
import { GoogleSignIn } from '@/components/GoogleSignIn';
import { PhoneOtp } from '@/components/PhoneOtp';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { inviteErrorMessage } from '@/lib/invites';
import { inviteLogin } from '@/lib/phone-auth.functions';

export const Route = createFileRoute('/join/$code')({
  head: () => ({ meta: [
    { title: 'ఆహ్వానం — గాయత్రి వన్ · Gayatri One' },
    { name: 'description', content: 'గాయత్రి వన్‌లో జాయిన్ అవ్వండి — మన ఊరు · మన బండి · మన పని.' },
    { property: 'og:title', content: 'గాయత్రి వన్‌లో జాయిన్ అవ్వండి' },
    { property: 'og:description', content: 'మీ వృత్తికి గాయత్రి వన్‌లో కస్టమర్లు దొరుకుతారు.' },
  ] }),
  component: JoinPage,
});

type Preview = { profession: string; inviter: string; phone_tail: string; claimed: boolean; expired: boolean };

function JoinPage() {
  const { code } = Route.useParams();
  const { data: me, isPending: meLoading } = useMe();
  const navigate = useNavigate();
  const claiming = useRef(false);
  const [claimError, setClaimError] = useState('');
  const qc = useQueryClient();
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  // The WhatsApp link itself signs the invited number in; no SMS code is spent on joining.
  const join = async () => {
    setJoining(true); setJoinError('');
    try {
      const { tokenHash } = await inviteLogin({ data: { code: code.toLowerCase() } });
      const { error } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ['me'] });
    } catch (failure) {
      setJoinError(inviteErrorMessage(failure));
    } finally { setJoining(false); }
  };
  const preview = useQuery({
    queryKey: ['invite-preview', code],
    queryFn: async () => (await supabase.rpc('invite_preview', { _code: code })).data as Preview | null,
  });

  // One tap: as soon as the invited person is signed in, the invite fills their number and profession.
  useEffect(() => {
    if (!me || claiming.current) return;
    claiming.current = true;
    void (async () => {
      const { data, error } = await supabase.rpc('claim_invite', { _code: code });
      if (error) { setClaimError(inviteErrorMessage(error)); return; }
      const result = data as { profession: string; phone_set: boolean } | null;
      toast.success(`స్వాగతం! మీ వృత్తి: ${result?.profession ?? ''}. ఇప్పుడు మీ వివరాలు పూర్తి చేయండి.`);
      await navigate({ to: '/dashboard', hash: 'account-profile', replace: true });
    })();
  }, [me, code, navigate]);

  const p = preview.data;
  return <main className="mx-auto flex min-h-screen max-w-md flex-col gap-5 bg-background px-5 py-8 text-foreground">
    <h1 className="text-3xl font-bold text-gold"><Brand /></h1>
    {preview.isPending || meLoading ? <p role="status">చూస్తున్నాం…</p>
      : !p ? <p role="alert">ఈ ఆహ్వాన లింక్ సరిగా లేదు.</p>
      : p.expired && !p.claimed ? <p role="alert">ఈ ఆహ్వాన లింక్ గడువు ముగిసింది. మళ్లీ లింక్ అడగండి.</p>
      : <>
        <section className="flex flex-col gap-2 rounded-xl border-2 border-gold p-4">
          <p className="text-xl font-bold text-gold text-balance">{p.inviter} గారు మిమ్మల్ని ఆహ్వానించారు</p>
          <p className="text-lg leading-relaxed">మీరు <strong>{p.profession}</strong> అయితే గాయత్రి వన్‌లో జాయిన్ అవ్వండి — మీ ఊరిలో కస్టమర్లు నేరుగా మిమ్మల్ని సంప్రదిస్తారు.</p>
          <p className="text-sm">మొబైల్ (చివరి 4 అంకెలు): ******{p.phone_tail}</p>
        </section>
        {me ? (claimError ? <><p role="alert">{claimError}</p><Button asChild><Link to="/dashboard" hash="account-profile">నా పేజీ తెరవండి</Link></Button></> : <p role="status">మీ ఖాతాలో చేరుస్తున్నాం…</p>)
          : !joinError && !p.claimed ? <Button type="button" className="h-14 text-lg" disabled={joining} onClick={() => void join()}>
            {joining ? 'జాయిన్ చేస్తున్నాం…' : 'జాయిన్ అవ్వండి · Join'}
          </Button>
          : <>
            {joinError && <p role="alert" className="leading-relaxed">{joinError}. మీ మొబైల్ నంబర్‌తో లాగిన్ అవ్వండి:</p>}
            <PhoneOtp mode="login" purpose="login" title="మొబైల్ నంబర్ + SMS కోడ్" />
            <p className="text-center text-sm">లేదా</p>
            <GoogleSignIn returnTo={`/join/${code}`} />
          </>}
      </>}
    <Button asChild variant="outline"><Link to="/" search={{}}>ముందు యాప్ చూడండి · Browse first</Link></Button>
  </main>;
}
