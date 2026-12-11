import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { DEFAULT_PAYMENT_REMINDER, NOTIFICATION_SETTINGS_KEY, parseNotificationSettings, type NotificationSettings } from '@/lib/notification-settings';

const QUERY = ['admin-notification-settings'] as const;

/** Controls for the automatic messages the server sends (stored in admin-only app_settings). */
export function AdminNotificationSettings() {
  const qc = useQueryClient();
  const { data, isPending } = useQuery({
    queryKey: QUERY,
    queryFn: async () => {
      const { data: row, error } = await supabase.from('app_settings').select('value').eq('key', NOTIFICATION_SETTINGS_KEY).maybeSingle();
      if (error) throw error;
      return parseNotificationSettings(row?.value);
    },
  });
  const [draft, setDraft] = useState<NotificationSettings | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setDraft(data); }, [data]);

  if (isPending || !draft) return <p className="text-sm">నోటిఫికేషన్ సెట్టింగ్స్ వస్తున్నాయి…</p>;
  const set = <K extends keyof NotificationSettings>(key: K, value: NotificationSettings[K]) => setDraft(prev => (prev ? { ...prev, [key]: value } : prev));
  const number = (value: string) => Number.parseInt(value, 10);

  const save = async () => {
    const clean = parseNotificationSettings(JSON.stringify(draft));
    setBusy(true);
    const { error } = await supabase.from('app_settings').upsert({ key: NOTIFICATION_SETTINGS_KEY, value: JSON.stringify(clean), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు'); return; }
    qc.setQueryData(QUERY, clean);
    setDraft(clean);
    toast.success('నోటిఫికేషన్ సెట్టింగ్స్ సేవ్ అయ్యాయి');
  };

  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-3" aria-labelledby="admin-notice-settings">
      <h2 id="admin-notice-settings" className="flex items-center gap-2 font-bold"><BellRing className="size-4" aria-hidden="true" />ఆటోమేటిక్ నోటిఫికేషన్ సెట్టింగ్స్</h2>

      <div className="flex flex-col gap-2 rounded-lg border p-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="ns-pay-on" className="font-semibold">రోజువారీ మృదువైన పేమెంట్ మెసేజ్</Label>
          <Switch id="ns-pay-on" checked={draft.paymentReminderEnabled} onCheckedChange={value => set('paymentReminderEnabled', value)} />
        </div>
        <Label htmlFor="ns-pay-text" className="text-sm">మెసేజ్</Label>
        <Textarea id="ns-pay-text" rows={4} maxLength={500} value={draft.paymentReminderText} onChange={event => set('paymentReminderText', event.target.value)} />
        <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => set('paymentReminderText', DEFAULT_PAYMENT_REMINDER)}>మొదటి మెసేజ్ తిరిగి పెట్టు</Button>
        <Label htmlFor="ns-pay-hour" className="text-sm">ఏ గంట తర్వాత పంపాలి (6–21, భారత సమయం)</Label>
        <Input id="ns-pay-hour" type="number" min={6} max={21} value={draft.paymentReminderHour} onChange={event => set('paymentReminderHour', number(event.target.value))} />
      </div>

      <div className="flex flex-col gap-2 rounded-lg border p-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="ns-area-on" className="font-semibold">ఏరియా గిరాకీ అలర్ట్స్ (నిజమైన బుకింగ్‌లకే)</Label>
          <Switch id="ns-area-on" checked={draft.areaAlertsEnabled} onCheckedChange={value => set('areaAlertsEnabled', value)} />
        </div>
        <Label htmlFor="ns-area-gap" className="text-sm">ఒకే యూజర్‌కు రెండు అలర్ట్ల మధ్య గంటలు (1–48)</Label>
        <Input id="ns-area-gap" type="number" min={1} max={48} value={draft.areaAlertGapHours} onChange={event => set('areaAlertGapHours', number(event.target.value))} />
      </div>

      <div className="flex flex-col gap-2 rounded-lg border p-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="ns-live-on" className="font-semibold">లైవ్ ట్రిప్ అలర్ట్స్ (బయలుదేరింది / ఆగింది)</Label>
          <Switch id="ns-live-on" checked={draft.liveTripAlertsEnabled} onCheckedChange={value => set('liveTripAlertsEnabled', value)} />
        </div>
        <Label htmlFor="ns-stop-min" className="text-sm">ఎన్ని నిమిషాలు ఆగితే అలర్ట్ (5–120)</Label>
        <Input id="ns-stop-min" type="number" min={5} max={120} value={draft.stopAlertMinutes} onChange={event => set('stopAlertMinutes', number(event.target.value))} />
      </div>

      <Button type="button" disabled={busy} onClick={() => void save()}>సేవ్ చేయండి</Button>
    </section>
  );
}
