import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { BULK_CONTACTS_KEY, parseBulkContacts } from '@/lib/bulk-contacts';
import { PUBLIC_SETTINGS_QUERY } from '@/lib/use-public-settings';
import { useMe } from '@/lib/session';

/** Master switch: whether members may pick many phone contacts at once. Off by default. */
export function AdminBulkContactsSwitch() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const queryKey = ['admin-bulk-contacts'];
  const setting = useQuery({
    queryKey,
    enabled: !!me?.isAdmin,
    // Keeps this switch in step when it is changed on another device.
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', BULK_CONTACTS_KEY).maybeSingle();
      if (error) throw error;
      return parseBulkContacts(data?.value);
    },
  });

  const toggle = async (enabled: boolean) => {
    setBusy(true);
    const { error } = await supabase.from('app_settings').upsert({ key: BULK_CONTACTS_KEY, value: JSON.stringify({ enabled }), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
    qc.setQueryData(queryKey, enabled);
    await qc.invalidateQueries({ queryKey: PUBLIC_SETTINGS_QUERY });
    toast.success(enabled ? 'ON: "Upload Contacts (.vcf / .csv)" బటన్ ఇప్పుడు కనిపిస్తుంది' : 'OFF: ఫైల్ అప్‌లోడ్ బటన్ ఎవరికీ కనిపించదు');
  };

  return <section className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`} className="text-xl font-bold">Enable Contact File Import (.vcf / .csv) · ON/OFF</h3>
    {setting.isPending && <p role="status">చూస్తున్నాం…</p>}
    {setting.isError && <p role="alert">సెట్టింగ్ రాలేదు</p>}
    {setting.data !== undefined && <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
      <Label htmlFor={`${id}-switch`} className="flex flex-col gap-0.5">
        <span className="text-base font-bold">కాంటాక్ట్స్ ఫైల్ (.vcf / .csv) అప్‌లోడ్ & కాంటాక్ట్స్ పికర్ · {setting.data ? 'ON' : 'OFF'}</span>
        <span className="text-sm font-normal leading-relaxed text-muted-foreground">
          {setting.data
            ? '"Upload Contacts (.vcf / .csv)" బటన్ కనిపిస్తోంది. మీరు OFF చేసే వరకు ON లోనే ఉంటుంది — ఎన్ని ఊర్ల ఫైల్స్ అయినా అప్‌లోడ్ చేయవచ్చు.'
            : 'ఫైల్ అప్‌లోడ్ బటన్, కాంటాక్ట్స్ బటన్ అన్ని ఫోన్లలో దాచబడ్డాయి — ఎవరికీ కనిపించవు. నంబర్లు చేతితో లేదా పేస్ట్ చేసి మాత్రమే జోడించవచ్చు.'}
        </span>
      </Label>
      <Switch id={`${id}-switch`} checked={setting.data} disabled={busy} onCheckedChange={value => void toggle(value)} />
    </div>}
  </section>;
}
