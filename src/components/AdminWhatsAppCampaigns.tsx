import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { mobilesFromText } from '@/lib/invites';
import { useMe } from '@/lib/session';

export const CAMPAIGNS_QUERY = ['admin-whatsapp-campaigns'] as const;
type Campaign = { id: string; send_at: string; status: string; message: string; total: number; sent_count: number; failed_count: number; skipped_count: number };

const STATUS: Record<string, string> = { scheduled: 'షెడ్యూల్ అయింది', sending: 'పంపుతున్నాం', sent: 'పంపడం పూర్తి', cancelled: 'రద్దు చేశారు' };

const when = (iso: string) => new Date(iso).toLocaleString('te-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

/** Saves a scheduled WhatsApp message for the selected numbers; the server sends it at `sendAt`. */
export async function scheduleWhatsAppCampaign(userId: string, phones: string[], message: string, sendAt: Date) {
  const unique = [...new Set(phones)];
  const { error } = await supabase.from('scheduled_whatsapp_campaigns').insert({ created_by: userId, phones: unique, message, send_at: sendAt.toISOString() });
  if (error) { toast.error('షెడ్యూల్ సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return false; }
  toast.success(`${unique.length} నంబర్లకు ${when(sendAt.toISOString())} కి పంపేలా షెడ్యూల్ చేశాం`);
  return true;
}

/** Scheduled admin WhatsApp messages (cancel any not yet finished) and the numbers that replied NO. */
export function AdminWhatsAppCampaigns() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [optOutText, setOptOutText] = useState('');
  const campaigns = useQuery({
    queryKey: CAMPAIGNS_QUERY,
    enabled: !!me?.isAdmin,
    refetchInterval: 30_000,
    queryFn: async (): Promise<Campaign[]> => {
      const { data, error } = await supabase.from('scheduled_whatsapp_campaigns')
        .select('id, send_at, status, message, phones, sent_count, failed_count, skipped_count').order('send_at', { ascending: false }).limit(30);
      if (error) throw error;
      return data.map(row => ({ ...row, total: row.phones.length }));
    },
  });
  const optOuts = useQuery({
    queryKey: ['admin-whatsapp-opt-outs'],
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from('whatsapp_opt_outs').select('phone').order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      return data.map(row => row.phone);
    },
  });

  const cancel = async (campaignId: string) => {
    const { data, error } = await supabase.rpc('cancel_whatsapp_campaign', { _id: campaignId });
    if (error || !data) { toast.error('రద్దు చేయలేకపోయాం'); return; }
    toast.success('షెడ్యూల్ రద్దు చేశాం');
    await qc.invalidateQueries({ queryKey: CAMPAIGNS_QUERY });
  };

  const addOptOuts = async () => {
    if (!me) return;
    const phones = mobilesFromText(optOutText);
    if (!phones.length) { toast.error('సరైన 10 అంకెల నంబర్లు ఇవ్వండి'); return; }
    const { error } = await supabase.from('whatsapp_opt_outs').upsert(phones.map(phone => ({ phone, added_by: me.id })), { onConflict: 'phone', ignoreDuplicates: true });
    if (error) { toast.error('సేవ్ కాలేదు'); return; }
    setOptOutText('');
    toast.success(`${phones.length} నంబర్లకు ఇక మెసేజ్ పంపము`);
    await qc.invalidateQueries({ queryKey: ['admin-whatsapp-opt-outs'] });
  };

  const removeOptOut = async (phone: string) => {
    const { error } = await supabase.from('whatsapp_opt_outs').delete().eq('phone', phone);
    if (error) { toast.error('తీసేయలేకపోయాం'); return; }
    await qc.invalidateQueries({ queryKey: ['admin-whatsapp-opt-outs'] });
  };

  return <section className="flex flex-col gap-3 rounded-lg border p-3" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`} className="flex items-center gap-2 font-bold"><CalendarClock className="size-5" aria-hidden="true" />షెడ్యూల్ చేసిన వాట్సాప్ మెసేజ్‌లు</h2>
    {campaigns.isPending && <p role="status">చూస్తున్నాం…</p>}
    {campaigns.isError && <p role="alert">జాబితా రాలేదు</p>}
    {campaigns.data?.length === 0 && <p className="text-sm text-muted-foreground">ఇంకా ఏదీ షెడ్యూల్ చేయలేదు</p>}
    <ul className="flex flex-col gap-2">
      {campaigns.data?.map(c => <li key={c.id} className="flex flex-col gap-1 rounded-md border p-2 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold">{when(c.send_at)}</span>
          <span>{STATUS[c.status] ?? c.status}</span>
        </div>
        <p className="line-clamp-2 text-muted-foreground">{c.message}</p>
        <p>{c.total} నంబర్లు · పంపినవి {c.sent_count}{c.failed_count ? ` · విఫలం ${c.failed_count}` : ''}{c.skipped_count ? ` · NO చెప్పినవారు ${c.skipped_count}` : ''}</p>
        {(c.status === 'scheduled' || c.status === 'sending') && <Button type="button" variant="outline" size="sm" className="h-10 self-start" onClick={() => void cancel(c.id)}>రద్దు చేయండి · Cancel</Button>}
      </li>)}
    </ul>

    <div className="flex flex-col gap-1.5 border-t pt-3">
      <Label htmlFor={`${id}-optout`}>NO అని రిప్లై ఇచ్చిన నంబర్లు (వీరికి ఇక ఏ మెసేజ్ వెళ్లదు)</Label>
      <Textarea id={`${id}-optout`} rows={2} value={optOutText} onChange={event => setOptOutText(event.target.value.slice(0, 6000))} placeholder="9XXXXXXXXX, 8XXXXXXXXX" />
      <Button type="button" variant="outline" className="h-10 self-start" onClick={() => void addOptOuts()}>జోడించండి</Button>
      {!!optOuts.data?.length && <ul className="flex flex-wrap gap-1.5" aria-label="NO చెప్పిన నంబర్లు">
        {optOuts.data.map(phone => <li key={phone} className="flex items-center gap-1 rounded-full border py-0.5 pl-2.5 pr-0.5 text-sm" translate="no">
          {phone}
          <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`${phone} తీసేయండి`} onClick={() => void removeOptOut(phone)}><X aria-hidden="true" /></Button>
        </li>)}
      </ul>}
    </div>
  </section>;
}
