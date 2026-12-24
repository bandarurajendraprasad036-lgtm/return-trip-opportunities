import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, CheckCircle2, VolumeX } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { supabase } from '@/integrations/supabase/client';
import { playTapBell } from '@/lib/bell';
import { safeLocal } from '@/lib/safe-storage';

type AdminAlert = { id: string; kind: string; message_te: string; message_en: string; details: string | null; occurrences: number; first_at: string; last_at: string };
const MUTED_KEY = 'gayatri-admin-alert-muted';
const RUNG_KEY = 'gayatri-admin-alert-rung';
const KIND_LABEL: Record<string, string> = {
  otp_quota: 'SMS OTP కోటా', otp_failure: 'SMS OTP', whatsapp: 'WhatsApp OTP / లాగిన్', payment: 'పేమెంట్', database: 'డేటాబేస్ / ప్రొఫైల్ సేవ్', auth: 'లాగిన్ (Google / SMS)', push: 'ఫోన్ నోటిఫికేషన్', service: 'సర్వీస్ బ్యాలెన్స్', safety: 'భద్రతా హెచ్చరిక (అత్యవసరం)',
};
const when = (value: string) => new Date(value).toLocaleString('te-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Red system-health bell for the admin: rings with sound for each new problem until resolved or muted. */
export function AdminAlertBell() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: alerts = [] } = useQuery({
    queryKey: ['admin-alerts'],
    refetchInterval: 20_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('admin_alerts').select('id,kind,message_te,message_en,details,occurrences,first_at,last_at').is('resolved_at', null).order('last_at', { ascending: false });
      if (error) throw error;
      return data as AdminAlert[];
    },
  });
  // A new login / OTP / profile problem shows (and rings) the moment it is raised; the poll above is the backup.
  useEffect(() => {
    const channel = supabase.channel('admin-alerts-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_alerts' }, () => { void qc.invalidateQueries({ queryKey: ['admin-alerts'] }); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [qc]);
  const [mutedUntil, setMutedUntil] = useState('');
  useEffect(() => { try { setMutedUntil(safeLocal.getItem(MUTED_KEY) ?? ''); } catch { /* optional */ } }, []);
  const latest = alerts[0]?.last_at ?? '';
  const ringing = alerts.length > 0 && latest > mutedUntil;
  const rungFor = useRef('');
  useEffect(() => { try { rungFor.current = safeLocal.getItem(RUNG_KEY) ?? ''; } catch { /* optional */ } }, []);

  // Sound repeats every 10 s while a new, unmuted problem is open.
  useEffect(() => {
    if (!ringing) return;
    // A refresh never re-rings a problem this device already rang for.
    if (rungFor.current >= latest) return;
    rungFor.current = latest;
    try { safeLocal.setItem(RUNG_KEY, latest); } catch { /* optional */ }
    playTapBell();
    const timer = window.setInterval(() => playTapBell(), 10_000);
    return () => window.clearInterval(timer);
  }, [ringing, latest]);

  const mute = () => {
    setMutedUntil(latest);
    try { safeLocal.setItem(MUTED_KEY, latest); } catch { /* optional */ }
  };
  const resolve = async (id: string) => {
    const { error } = await supabase.rpc('resolve_admin_alert', { _id: id });
    if (error) { toast.error('మార్చలేకపోయాం'); return; }
    toast.success('పరిష్కరించినట్లు గుర్తించాం');
    await qc.invalidateQueries({ queryKey: ['admin-alerts'] });
  };

  return <>
    <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} aria-label={`సిస్టమ్ అలర్ట్స్: ${alerts.length}`}
      className={`relative h-9 gap-1 px-2 ${alerts.length ? 'border-alert text-alert' : ''}`}>
      <BellRing className={`size-5 ${ringing ? 'bell-shake' : ''}`} aria-hidden="true" />
      {alerts.length > 0 && <span className="rounded-full bg-alert px-1.5 text-xs font-bold text-alert-foreground">{alerts.length}</span>}
    </Button>
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="right" className="w-full max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>సిస్టమ్ అలర్ట్స్ · System alerts</SheetTitle>
          <SheetDescription>లోపాలు, కోటా పరిమితులు, తక్కువ బ్యాలెన్స్ ఇక్కడ కనిపిస్తాయి.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-3 p-4">
          {alerts.length === 0 ? <p className="flex items-center gap-2 text-live"><CheckCircle2 className="size-5" aria-hidden="true" />అన్నీ బాగున్నాయి · All systems normal</p> : <>
            {ringing && <Button type="button" variant="outline" className="gap-2" onClick={mute}><VolumeX aria-hidden="true" />Mute Bell</Button>}
            <ul className="flex flex-col gap-3">
              {alerts.map(alert => <li key={alert.id} className="flex flex-col gap-2 rounded-lg border-2 border-alert p-3">
                <p className="text-xs font-bold uppercase text-alert">{KIND_LABEL[alert.kind] ?? alert.kind} · {alert.occurrences} సార్లు</p>
                <p className="font-bold leading-snug">{alert.message_te}</p>
                <p className="text-sm leading-snug">{alert.message_en}</p>
                {alert.details && <p className="break-words rounded bg-muted p-2 font-mono text-xs">{alert.details}</p>}
                <p className="text-xs">మొదట: {when(alert.first_at)} · చివరగా: {when(alert.last_at)}</p>
                <Button type="button" size="sm" className="gap-2 self-start" onClick={() => void resolve(alert.id)}><CheckCircle2 aria-hidden="true" />Mark Resolved</Button>
              </li>)}
            </ul>
          </>}
        </div>
      </SheetContent>
    </Sheet>
  </>;
}
