import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';

/** Prize money ON/OFF + amount for one competition box or award category. OFF = no prize label anywhere. */
export function AdminPrizeEditor({ kind, id, name, enabled, text, onSaved }: {
  kind: 'box' | 'category'; id: string; name: string; enabled: boolean; text: string | null; onSaved: () => Promise<unknown>;
}) {
  const fieldId = useId();
  const [on, setOn] = useState(enabled);
  const [amount, setAmount] = useState(text ?? '');
  const [busy, setBusy] = useState(false);
  const dirty = on !== enabled || amount.trim() !== (text ?? '').trim();

  const save = async (nextOn = on) => {
    if (nextOn && !amount.trim()) { toast.error('ప్రైజ్ మనీ అమౌంట్ / వివరాలు టైప్ చేయండి'); return; }
    setBusy(true);
    const { error } = await supabase.rpc('admin_set_competition_prize', { _kind: kind, _id: id, _enabled: nextOn, _text: amount });
    setBusy(false);
    if (error) { toast.error('ప్రైజ్ మనీ సేవ్ కాలేదు'); setOn(enabled); return; }
    toast.success(nextOn ? 'ప్రైజ్ మనీ ON — యూజర్లకు కనిపిస్తుంది' : 'ప్రైజ్ మనీ OFF — ఎక్కడా కనిపించదు');
    await onSaved();
  };

  return <div className="flex flex-col gap-2 rounded-md border border-dashed p-2">
    <div className="flex items-center justify-between gap-2">
      <Label htmlFor={`${fieldId}-on`} className="text-sm font-bold">ప్రైజ్ మనీ (Prize Money) <span className="font-normal text-muted-foreground">{on ? 'ON' : 'OFF'}</span></Label>
      <Switch id={`${fieldId}-on`} aria-label={`${name} ప్రైజ్ మనీ`} checked={on} disabled={busy}
        onCheckedChange={value => { setOn(value); if (!value || amount.trim()) void save(value); }} />
    </div>
    {on && <form className="flex gap-2" onSubmit={event => { event.preventDefault(); void save(); }}>
      <Input aria-label={`${name} ప్రైజ్ మనీ అమౌంట్`} value={amount} maxLength={200} placeholder="ఉదా: ₹50,000 మొదటి బహుమతి"
        onChange={event => setAmount(event.target.value)} className="min-h-10" />
      <Button type="submit" size="sm" className="min-h-10 shrink-0" disabled={busy || !dirty}>సేవ్</Button>
    </form>}
  </div>;
}
