import { useQuery } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

type Alert = { id: string; message_te: string; last_at: string; details: string | null };
const when = (value: string) => new Date(value).toLocaleString('te-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Red warning at the top of the admin panel while a WhatsApp OTP failure or SIM logout is unresolved, with the numbers that failed. */
export function AdminWhatsAppDownBanner() {
  const { data } = useQuery({
    queryKey: ['admin-whatsapp-down'],
    refetchInterval: 20_000,
    queryFn: async () => {
      const alerts = await supabase.from('admin_alerts').select('id,message_te,last_at,details').eq('kind', 'whatsapp').is('resolved_at', null).order('last_at', { ascending: false });
      if (alerts.error) throw alerts.error;
      const rows = (alerts.data ?? []) as Alert[];
      if (!rows.length) return { alerts: rows, phones: [] as string[] };
      const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
      const failed = await supabase.from('login_issue_log').select('phone,created_at').eq('stage', 'whatsapp_otp').gte('created_at', since).order('created_at', { ascending: false }).limit(30);
      const fromLog = (failed.data ?? []).map(r => String(r.phone ?? '')).filter(Boolean);
      const fromDetails = rows.map(r => /phone=(\d{10})/.exec(r.details ?? '')?.[1] ?? '').filter(Boolean);
      return { alerts: rows, phones: [...new Set([...fromLog, ...fromDetails])].slice(0, 12) };
    },
  });
  if (!data?.alerts.length) return null;
  return <section role="alert" aria-labelledby="whatsapp-down-title" className="flex flex-col gap-2 rounded-xl border-2 border-alert bg-alert p-3 text-alert-foreground">
    <h2 id="whatsapp-down-title" className="flex items-center gap-2 text-base font-extrabold"><TriangleAlert aria-hidden="true" className="size-5 shrink-0" />వాట్సాప్ API (7032436036) హెచ్చరిక</h2>
    <ul className="flex flex-col gap-1">
      {data.alerts.map(alert => <li key={alert.id} className="text-pretty text-sm font-bold leading-relaxed">{alert.message_te} <span className="font-normal">({when(alert.last_at)})</span></li>)}
    </ul>
    {data.phones.length > 0 && <p className="text-sm leading-relaxed">OTP వెళ్ళని కస్టమర్ నంబర్లు: <span translate="no" className="font-mono font-bold">{data.phones.join(', ')}</span></p>}
    <p className="text-xs leading-relaxed">WaSender లో SIM ని మళ్ళీ కనెక్ట్ చేసిన తర్వాత పై ఎరుపు గంటలో Mark Resolved నొక్కండి (కనెక్ట్ అయితే ఆటోమేటిక్‌గా కూడా పోతుంది).</p>
  </section>;
}
