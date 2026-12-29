import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BadgeCheck, CalendarDays, Crown, Heart, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PaymentBox } from '@/components/horoscope/PaymentBox';
import { MemberPanchang } from '@/components/horoscope/MemberPanchang';
import { MarriageMatch } from '@/components/horoscope/MarriageMatch';
import { DEFAULT_OFFER, indianMobile, typedMobile, useHoroscopeOffer } from '@/lib/horoscope-offer';
import { buyHoroscopeMembership, getHoroscopeMembership } from '@/lib/horoscope-membership.functions';
import { MEMBERSHIP_CHANGED_EVENT, isRunning, loadMembership, saveMembership, untilLabel, type SavedMembership } from '@/lib/horoscope-member';

const BENEFITS = [
  'గ్రహ దోషాలు & నివారణ పరిహారాలు (ప్రతి జాతకానికి)',
  'మీ జాతకంపై ప్రత్యేక ప్రశ్నలు',
  'నిత్య తిథి-వారం-నక్షత్రం',
  'పెళ్లి పొంతన: లగ్నం, రాశి, నక్షత్రం, అష్టకూట 36 గుణాలు',
];

/** Tracks the membership saved on this phone, re-checked with the server so an expired or wrong one is dropped. */
export function useMembership() {
  const [saved, setSaved] = useState<SavedMembership | null>(null);
  useEffect(() => {
    const read = () => setSaved(loadMembership());
    read();
    window.addEventListener(MEMBERSHIP_CHANGED_EVENT, read);
    return () => window.removeEventListener(MEMBERSHIP_CHANGED_EVENT, read);
  }, []);
  const check = useQuery({
    queryKey: ['horoscope-membership', saved?.phone, saved?.key],
    queryFn: () => getHoroscopeMembership({ data: { phone: saved!.phone, key: saved!.key } }),
    enabled: !!saved, staleTime: 5 * 60_000,
  });
  const until = check.data?.until ?? null;
  useEffect(() => {
    if (!saved || !check.isSuccess) return;
    if (!until) saveMembership(null);
    else if (until !== saved.until) saveMembership({ ...saved, until });
  }, [saved, check.isSuccess, until]);
  // Only the server's answer opens the member area; the saved copy just remembers which number and key to ask about.
  const membership = saved && until && isRunning(until) ? { ...saved, until } : null;
  return { membership, checking: !!saved && check.isPending };
}

/** "AI తో జాతకం" dialog: the ₹ yearly membership offer, or (for members) daily panchang and marriage matching. */
export function MembershipCard({ defaultPhone, startJoin = false }: { defaultPhone: string; startJoin?: boolean }) {
  const { data: offer = DEFAULT_OFFER } = useHoroscopeOffer();
  const { membership, checking } = useMembership();
  const [open, setOpen] = useState<'panchang' | 'match' | 'join' | null>(startJoin ? 'join' : null);

  if (checking) return <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" aria-hidden="true" />సభ్యత్వం చూస్తున్నాం…</p>;

  if (membership) {
    return <section aria-label="వార్షిక సభ్యత్వం" className="flex flex-col gap-3 rounded-xl border-2 border-gold bg-card p-3">
      <p className="flex items-start gap-2 text-pretty font-extrabold leading-relaxed text-gold">
        <BadgeCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        వార్షిక సభ్యత్వం {untilLabel(membership.until)} వరకు ఉంది ({membership.phone})
      </p>
      <p className="text-pretty text-sm leading-relaxed">మీ జాతకంలో దోషాలు & పరిహారాలు, ప్రశ్నలు ఇప్పుడు ఉచితం. కింద రోజూ చూసుకోండి:</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Button type="button" variant={open === 'panchang' ? 'default' : 'outline'} aria-expanded={open === 'panchang'} className="h-auto min-h-12 whitespace-normal font-bold"
          onClick={() => setOpen(open === 'panchang' ? null : 'panchang')}><CalendarDays aria-hidden="true" />నిత్య తిథి-వారం-నక్షత్రం</Button>
        <Button type="button" variant={open === 'match' ? 'default' : 'outline'} aria-expanded={open === 'match'} className="h-auto min-h-12 whitespace-normal font-bold"
          onClick={() => setOpen(open === 'match' ? null : 'match')}><Heart aria-hidden="true" />పెళ్లి పొంతన (36 గుణాలు)</Button>
      </div>
      {open === 'panchang' && <MemberPanchang membership={membership} />}
      {open === 'match' && <MarriageMatch membership={membership} />}
    </section>;
  }

  return <section aria-label="వార్షిక సభ్యత్వం" className="flex flex-col gap-3 rounded-xl border-2 border-gold bg-card p-3">
    <p className="flex items-start gap-2 text-pretty font-extrabold leading-relaxed text-gold">
      <Crown className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      కేవలం ₹{offer.yearly} తో 365 రోజుల వార్షిక సభ్యత్వం
    </p>
    <ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed">
      {BENEFITS.map(item => <li key={item}>{item}</li>)}
    </ul>
    {open === 'join'
      ? <JoinMembership price={offer.yearly} defaultPhone={defaultPhone} />
      : <Button type="button" variant="destructive" className="min-h-12 border-2 border-gold font-extrabold" onClick={() => setOpen('join')}>₹{offer.yearly} సభ్యత్వం తీసుకోండి</Button>}
  </section>;
}

/** How the ₹ QR and the + button work, in order, before the member pays. */
function PaymentGuide({ price }: { price: number }) {
  const steps = [
    'కింద మీ WhatsApp నంబర్ ఇవ్వగానే QR స్కానర్ వస్తుంది.',
    `PhonePe / Google Pay / Paytm లాంటి ఏ UPI యాప్‌తో అయినా ఆ QR స్కాన్ చేయండి. ₹${price} అమౌంట్ ఆటోమేటిక్‌గా వస్తుంది, మీరు టైప్ చేయనక్కర్లేదు.`,
    'పేమెంట్ పూర్తవగానే ఆ స్క్రీన్‌షాట్ తీయండి.',
    'QR కింద ఉన్న ప్లస్ (+) బటన్ నొక్కి ఆ స్క్రీన్‌షాట్ ఎంచుకోండి. వెంటనే ఆటోమేటిక్‌గా మీ జాతకం సభ్యత్వం అన్‌లాక్ అవుతుంది.',
  ];
  return <div className="flex flex-col gap-2 rounded-lg border border-gold/60 p-3">
    <p className="text-pretty text-sm font-extrabold">₹{price} ఎలా చెల్లించాలి?</p>
    <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm leading-relaxed">
      {steps.map(step => <li key={step} className="text-pretty">{step}</li>)}
    </ol>
  </div>;
}

function JoinMembership({ price, defaultPhone }: { price: number; defaultPhone: string }) {
  const [phone, setPhone] = useState(typedMobile(defaultPhone));
  const [busy, setBusy] = useState(false);
  const mobile = indianMobile(phone);

  const join = async (screenshot?: string) => {
    if (!mobile) { toast.error('ముందు మీ WhatsApp నంబర్ ఇవ్వండి'); return; }
    setBusy(true);
    try {
      const membership = await buyHoroscopeMembership({ data: { phone: mobile, ...(screenshot ? { screenshot } : {}) } });
      saveMembership(membership);
      toast.success(`సభ్యత్వం ${untilLabel(membership.until)} వరకు అన్‌లాక్ అయింది`);
    } catch (error) { toast.error(error instanceof Error ? error.message : 'ఇప్పుడు కాలేదు, మళ్ళీ ప్రయత్నించండి'); }
    finally { setBusy(false); }
  };

  return <div className="flex flex-col gap-3">
    {price > 0 && <PaymentGuide price={price} />}
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="member-phone">మీ WhatsApp నంబర్ (సభ్యత్వం ఈ నంబర్‌కే)</Label>
      <Input id="member-phone" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={18} value={phone} placeholder="98765 43210"
        className="min-h-11" onChange={event => setPhone(typedMobile(event.target.value))} />
    </div>
    {!mobile
      ? <p className="text-pretty text-sm text-muted-foreground">నంబర్ ఇవ్వగానే చెల్లింపు QR వస్తుంది.</p>
      : price > 0
        ? <PaymentBox amount={price} title="AI జాతకం వార్షిక సభ్యత్వం (365 రోజులు)" busy={busy} onScreenshot={join} />
        : <Button type="button" className="min-h-12 font-extrabold" disabled={busy} onClick={() => void join()}>
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}ఉచితంగా సభ్యత్వం తీసుకోండి
          </Button>}
  </div>;
}
