import { useState } from 'react';
import { Pencil, Save, WalletCards } from 'lucide-react';
import { toast } from 'sonner';
import { AutoGrowTextarea } from '@/components/AutoGrowTextarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useJsonSetting, useSaveJsonSetting } from '@/lib/app-setting';
import { DEFAULT_PLANS, MEMBERSHIP_PLANS_KEY, PLAN_PRICES, plansSchema, type MembershipPlan } from '@/lib/membership-plans';

type Draft = { id: MembershipPlan['id']; title: string; subtitle: string; points: string };
const toDraft = (plan: MembershipPlan): Draft => ({ id: plan.id, title: plan.title, subtitle: plan.subtitle, points: plan.points.join('\n') });
const fromDraft = (draft: Draft): MembershipPlan => ({
  id: draft.id, title: draft.title.trim(), subtitle: draft.subtitle.trim(),
  points: draft.points.split('\n').map(line => line.trim()).filter(Boolean),
});

/** Admin: edit the words of the Free, ₹349 and ₹749 plans. Prices are fixed by the payment rules. */
export function AdminPlansEditor() {
  const { data: plans = DEFAULT_PLANS } = useJsonSetting(MEMBERSHIP_PLANS_KEY, plansSchema, DEFAULT_PLANS);
  const save = useSaveJsonSetting(MEMBERSHIP_PLANS_KEY, plansSchema);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [busy, setBusy] = useState(false);

  const update = (id: Draft['id'], field: keyof Omit<Draft, 'id'>, value: string) =>
    setDrafts(current => current?.map(draft => (draft.id === id ? { ...draft, [field]: value } : draft)) ?? null);

  const submit = async () => {
    if (!drafts) return;
    const next = drafts.map(fromDraft);
    if (next.some(plan => !plan.title)) { toast.error('ప్రతి ప్లాన్‌కు పేరు ఇవ్వండి'); return; }
    setBusy(true);
    try { await save(next); toast.success('ప్లాన్ వివరాలు సేవ్ అయ్యాయి'); setDrafts(null); }
    catch { toast.error('సేవ్ కాలేదు · Not saved'); }
    finally { setBusy(false); }
  };

  return <section aria-labelledby="admin-plans-title" className="flex flex-col gap-3 rounded-xl border bg-card p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="admin-plans-title" className="flex items-center gap-2 text-lg font-bold text-gold">
        <WalletCards className="size-4" aria-hidden="true" />Edit Package Plans (ప్లాన్ వివరాలు మార్చండి)
      </h2>
      {drafts
        ? <div className="flex gap-2">
          <Button type="button" size="sm" disabled={busy} onClick={() => void submit()}><Save aria-hidden="true" />Save</Button>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setDrafts(null)}>రద్దు</Button>
        </div>
        : <Button type="button" size="sm" variant="outline" onClick={() => setDrafts(plans.map(toDraft))}><Pencil aria-hidden="true" />Edit</Button>}
    </div>
    <p className="text-sm leading-relaxed">ధరలు (₹0, ₹349, ₹749) చెల్లింపు నియమాలకు స్థిరం; పేర్లు, ఉపశీర్షికలు, వివరాలు ఇక్కడ మార్చవచ్చు. వివరాల్లో ఒక్కో లైన్ ఒక పాయింట్.</p>
    <div className="flex flex-col gap-3">
      {(drafts ?? plans.map(toDraft)).map(draft => <fieldset key={draft.id} disabled={!drafts || busy} className="flex flex-col gap-2 rounded-lg border p-3">
        <legend className="px-1 text-sm font-bold">₹{PLAN_PRICES[draft.id]}/- ప్లాన్</legend>
        <Label htmlFor={`plan-${draft.id}-title`}>పేరు · Title</Label>
        <AutoGrowTextarea id={`plan-${draft.id}-title`} value={draft.title} maxLength={60} onChange={event => update(draft.id, 'title', event.target.value.replace(/\n/g, ' '))} />
        <Label htmlFor={`plan-${draft.id}-subtitle`}>ఉపశీర్షిక · Subtitle</Label>
        <AutoGrowTextarea id={`plan-${draft.id}-subtitle`} value={draft.subtitle} maxLength={80} onChange={event => update(draft.id, 'subtitle', event.target.value.replace(/\n/g, ' '))} />
        <Label htmlFor={`plan-${draft.id}-points`}>వివరాలు · Points (ఒక్కో లైన్ ఒక పాయింట్)</Label>
        <AutoGrowTextarea id={`plan-${draft.id}-points`} value={draft.points} maxLength={4000} onChange={event => update(draft.id, 'points', event.target.value)} />
      </fieldset>)}
    </div>
  </section>;
}
