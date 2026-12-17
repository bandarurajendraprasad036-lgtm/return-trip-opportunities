import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { PaymentHelpButton } from '@/components/PaymentHelpButton';
import { PaymentScanner } from '@/components/PaymentScanner';
import { MembershipEvidenceForm } from '@/components/MembershipEvidenceForm';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useJsonSetting } from '@/lib/app-setting';
import { DEFAULT_PLANS, MEMBERSHIP_PLANS_KEY, PLAN_IDS, PLAN_PRICES, planById, planPillLabel, plansSchema, type PlanId } from '@/lib/membership-plans';

const FREE_RULES_TEXT =
  'మీరు ఫ్రీగా మా గాయత్రీ వన్ లో పోస్ట్ (గంట కొట్టాలి అనుకుంటే మా గాయత్రీ వన్ లో మీ పూర్తి వివరాలు(profile)నింపాలి. మీ పూర్తి వివరాలు ఫిల్ చేయకుంటే మీకు ఏది కావాలన్నా గంట మోగదు.. చాట్ కూడా చేయరాదు';

const GAYATRI_ONE_RULES = [
  'చూడడం అందరికీ ఫ్రీ, చాట్ చేయడం అందరికీ ఫ్రీ.',
  'ఎవరైనా చాట్ చేసుకోవచ్చు, కానీ ఎవరితోనూ చాట్ చేయాలన్నా కూడా మా గాయత్రివన్ లో మీ పూర్తి వివరాలు నింపాలి',
  'గాయత్రి వన్ నుండి ఏ ఆర్డర్ వచ్చినా — ఎవరు లారీ కావాలన్నా, ఎవరు ఐచర్ కావాలన్నా, లేకపోతే ప్లంబర్ వర్క్ ఎవరు కావాలన్నా కూడా పేమెంట్ చేసిన వారికి మొదటి ప్రాధాన్యత ఉంటుంది, తర్వాతనే మిగతా వారికి వస్తుంది.',
];

/**
 * Membership plans: Free ₹0, ₹349 and ₹749 tabs. One selected plan drives the QR amount, the details box,
 * the screenshot form and the bottom label, so the amount paid always matches the amount submitted.
 */
export function Prime99Payment({ compact = false, bellPayment = false }: { compact?: boolean; bellPayment?: boolean }) {
  const { data: plans = DEFAULT_PLANS } = useJsonSetting(MEMBERSHIP_PLANS_KEY, plansSchema, DEFAULT_PLANS);
  const [selected, setSelected] = useState<PlanId>(bellPayment ? 'p349' : 'p749');
  const [rulesOpen, setRulesOpen] = useState(false);
  const plan = planById(plans, selected);
  const price = PLAN_PRICES[selected];

  return (
    <section className={compact ? 'flex flex-col gap-3 profile-copy' : 'flex flex-col gap-4 border-y py-4 profile-copy'} aria-label="మెంబర్‌షిప్ ప్లాన్స్">
      {price > 0 && <PaymentScanner amount={price} compact={compact} />}
      {price > 0 && <PaymentHelpButton />}

      <div role="tablist" aria-label="ప్లాన్ ఎంచుకోండి" className="grid grid-cols-3 gap-2">
        {PLAN_IDS.map(id => {
          const tab = planById(plans, id);
          const active = id === selected;
          return <Button key={id} type="button" role="tab" id={`plan-tab-${id}`} aria-selected={active} aria-controls="plan-details"
            variant={active ? 'default' : 'outline'} onClick={() => setSelected(id)}
            className={`h-auto min-h-16 flex-col gap-0.5 whitespace-normal px-1 py-2 text-center text-sm font-bold leading-snug ${id === 'free' && !active ? 'border-live text-live' : ''}`}>
            <span>{tab.title}</span>
            <span className="text-xs font-normal leading-snug">{tab.subtitle}</span>
          </Button>;
        })}
      </div>

      <div id="plan-details" role="tabpanel" aria-labelledby={`plan-tab-${selected}`}>
        {selected === 'free' ? (
          <div className="flex flex-col gap-2 rounded-xl border-2 border-live bg-card p-4">
            <p className="flex items-center gap-2 text-lg font-bold text-live"><CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />మీరు ప్రస్తుతం ఉచిత ప్లాన్‌లో ఉన్నారు</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed">{plan.points.map(point => <li key={point}>{point}</li>)}</ul>
            <Button type="button" className="mt-1 h-auto min-h-11 whitespace-normal" onClick={() => setSelected('p749')}>
              అప్‌గ్రేడ్ చేయండి · ₹749/- ప్లాన్ చూడండి
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5 rounded-xl border-2 border-gold bg-card p-3">
            <p className="font-bold text-gold">{plan.title} · {plan.subtitle}</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed">{plan.points.map(point => <li key={point}>{point}</li>)}</ul>
          </div>
        )}
      </div>

      {price > 0 && <MembershipEvidenceForm key={price} amount={price} />}

      <Button type="button" variant="outline" className="h-auto min-h-11 w-full whitespace-normal rounded-full" onClick={() => setRulesOpen(true)}>
        {planPillLabel(selected)}
      </Button>

      <Dialog open={rulesOpen} onOpenChange={setRulesOpen}>
        <DialogContent className="flex max-h-[85svh] flex-col gap-4 overflow-y-auto" aria-describedby={undefined}>
          <DialogTitle>మెంబర్‌షిప్ ప్లాన్స్ - గాయత్రి వన్</DialogTitle>
          <div className="flex flex-col gap-2 rounded-md border p-3 text-sm leading-relaxed">
            <p className="font-semibold">ఫ్రీ నియమాలు :</p>
            <p>{FREE_RULES_TEXT}</p>
            <p className="pt-1 font-semibold">గాయత్రి వన్ నియమాలు :</p>
            <ul className="flex list-disc flex-col gap-1 pl-5">{GAYATRI_ONE_RULES.map(rule => <li key={rule}>{rule}</li>)}</ul>
          </div>
          {PLAN_IDS.map(id => {
            const item = planById(plans, id);
            return <div key={id} className="flex flex-col gap-2 rounded-md border p-3">
              <Button type="button" variant={id === selected ? 'default' : 'outline'} className="h-auto w-full justify-start whitespace-normal text-left" onClick={() => setSelected(id)}>
                {item.title} · {item.subtitle}
              </Button>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed">{item.points.map(point => <li key={point}>{point}</li>)}</ul>
            </div>;
          })}
          <Button type="button" className="h-auto w-full whitespace-normal" onClick={() => setRulesOpen(false)}>ఈ ప్లాన్‌ను ఎంచుకోండి ({planById(plans, selected).title})</Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
