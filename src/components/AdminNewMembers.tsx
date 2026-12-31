import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, Mail, MessageCircle, MessagesSquare, Phone, SendHorizontal, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { RING_BELL_REMINDER } from '@/lib/org-chat-help';
import { replyToOrgChat } from '@/lib/org-chat.functions';

/**
 * Free in-app message to one member: saved in their "మా సంస్థతో చాట్" window (no WhatsApp cost) with a web push bell.
 * A member who has not rung the bell also gets the "ring the bell and add your number" reminder.
 */
function InAppChat({ memberId, rangBell }: { memberId: string; rangBell: boolean }) {
  const id = useId();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const send = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await replyToOrgChat({ data: { memberId, message: rangBell ? text : `${text}\n\n${RING_BELL_REMINDER}`.slice(0, 1000) } });
      setDraft('');
      setOpen(false);
      toast.success('మెసేజ్ సభ్యుని యాప్ చాట్‌కు వెళ్లింది (WhatsApp ఖర్చు లేదు)');
      await qc.invalidateQueries({ queryKey: ['admin-org-chats'] });
    } catch {
      toast.error('మెసేజ్ వెళ్లలేదు. మళ్ళీ ప్రయత్నించండి');
    } finally { setSending(false); }
  };
  if (!open) return <Button type="button" size="sm" className="min-h-10" onClick={() => setOpen(true)}><MessagesSquare aria-hidden="true" />💬 యాప్ చాట్ పంపండి (In-App Chat)</Button>;
  return <form className="flex flex-col gap-2" onSubmit={event => { event.preventDefault(); void send(); }}>
    <label htmlFor={`${id}-msg`} className="text-sm font-bold">యాప్ చాట్ మెసేజ్</label>
    <Textarea id={`${id}-msg`} rows={3} maxLength={800} value={draft} onChange={event => setDraft(event.target.value)} className="text-base" autoFocus
      placeholder="నమస్తే, గాయత్రి వన్ నుండి…" />
    {!rangBell && <p className="text-xs leading-relaxed text-muted-foreground">దీనితో పాటు ఈ గుర్తు కూడా వెళ్తుంది: {RING_BELL_REMINDER}</p>}
    <div className="grid grid-cols-2 gap-2">
      <Button type="button" variant="outline" size="sm" className="min-h-10" onClick={() => setOpen(false)}>వద్దు</Button>
      <Button type="submit" size="sm" className="min-h-10" disabled={sending || !draft.trim()}><SendHorizontal aria-hidden="true" />{sending ? 'పంపుతున్నాం…' : 'పంపండి'}</Button>
    </div>
  </form>;
}

const RANGES = [{ days: 1, label: 'ఈరోజు' }, { days: 7, label: '7 రోజులు' }, { days: 30, label: '30 రోజులు' }] as const;
const METHOD = { gmail: { label: 'Gmail', Icon: Mail }, whatsapp: { label: 'WhatsApp', Icon: MessageCircle }, mobile: { label: 'మొబైల్ OTP', Icon: Smartphone } } as const;
const UPDATE: Record<string, string> = {
  day1: 'స్వాగతం + సెటప్ లింక్', day2: 'గంట Allow గుర్తు', day3: 'పనుల గుర్తు', day4: 'పనుల గుర్తు', day5: 'చందా విన్నపం',
  sunday_setup: 'ఆదివారం సెటప్ గుర్తు', sunday_subscribe: 'ఆదివారం చందా గుర్తు', daily_setup: 'డౌన్‌లోడ్ + గంట + నంబర్ ఇవ్వండి', daily_post: 'ఈరోజు పోస్ట్ చేయండి / గంట కొట్టండి',
};

const dayKey = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
function joinedText(iso: string) {
  const day = dayKey(new Date(iso));
  const time = new Date(iso).toLocaleTimeString('te-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
  if (day === dayKey(new Date())) return `ఈరోజు ${time}`;
  if (day === dayKey(new Date(Date.now() - 86_400_000))) return `నిన్న ${time}`;
  return new Date(iso).toLocaleDateString('te-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' });
}

/** Everyone who joined lately (Gmail, mobile OTP, WhatsApp) with setup status and their last morning update. */
export function AdminNewMembers() {
  const { data: me } = useMe();
  const [days, setDays] = useState<number>(7);
  const members = useQuery({
    queryKey: ['admin-new-members', days],
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_new_members', { _days: days });
      if (error) throw error;
      return data ?? [];
    },
  });
  const rows = members.data ?? [];
  const today = rows.filter(row => dayKey(new Date(row.joined_at)) === dayKey(new Date())).length;
  const pending = rows.filter(row => !row.bell).length;

  return <section className="flex flex-col gap-3" aria-labelledby="new-members-title">
    <h3 id="new-members-title" className="sr-only">కొత్త సభ్యులు</h3>
    <div className="flex flex-wrap gap-2" role="group" aria-label="ఎన్ని రోజులు">
      {RANGES.map(range => <Button key={range.days} type="button" size="sm" className="min-h-10" variant={days === range.days ? 'default' : 'outline'}
        aria-pressed={days === range.days} onClick={() => setDays(range.days)}>{range.label}</Button>)}
    </div>
    {members.data && <p className="text-sm leading-relaxed">
      మొత్తం <strong>{rows.length}</strong> · ఈరోజు <strong>{today}</strong> · సెటప్ పెండింగ్ <strong>{pending}</strong>
      <span className="block text-muted-foreground">సెటప్ (యాప్ + గంట + నంబర్) పూర్తి అయ్యేవరకు రోజూ ఉదయం గుర్తు వెళ్తుంది; పూర్తయిన వాళ్ళకి రోజూ &quot;ఈరోజు పోస్ట్ చేయండి&quot; వెళ్తుంది.</span>
    </p>}
    {members.isPending && <p role="status">చూస్తున్నాం…</p>}
    {members.isError && <p role="alert">జాబితా రాలేదు. <Button variant="link" className="px-1" onClick={() => void members.refetch()}>మళ్లీ</Button></p>}
    {members.data && rows.length === 0 && <p>ఈ రోజుల్లో కొత్తవాళ్ళు ఎవరూ లేరు</p>}
    <ul className="flex flex-col gap-2">
      {rows.map(row => {
        const method = METHOD[row.method as keyof typeof METHOD] ?? METHOD.mobile;
        const unfinished = row.stage !== 'registered';
        return <li key={row.user_id ?? `wa-${row.phone}`} className="flex flex-col gap-2 rounded-lg border bg-card p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 break-words font-bold" translate="no">{row.full_name || (unfinished ? 'వాట్సాప్ లో Hi పంపారు' : 'పేరు ఇవ్వలేదు')}</p>
            <span className="shrink-0 text-xs text-muted-foreground">{joinedText(row.joined_at)}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="flex items-center gap-1 rounded-full border px-2 py-0.5"><method.Icon className="size-3.5" aria-hidden="true" />{method.label}</span>
            {row.bell
              ? <span className="flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 font-bold text-primary-foreground"><Bell className="size-3.5" aria-hidden="true" />గంట కొట్టారు{row.bell_at ? ` · ${joinedText(row.bell_at)}` : ''}</span>
              : <span className="flex items-center gap-1 rounded-full bg-destructive px-2 py-0.5 font-bold text-destructive-foreground"><BellOff className="size-3.5" aria-hidden="true" />{unfinished ? 'రిజిస్ట్రేషన్ పూర్తి కాలేదు' : 'గంట కొట్టలేదు'}</span>}
            {!unfinished && row.bell && !row.push && <span className="rounded-full border px-2 py-0.5">నోటిఫికేషన్ Allow కాలేదు</span>}
            {!unfinished && row.phone && !row.mobile_verified && <span className="rounded-full border px-2 py-0.5">నంబర్ (OTP లేకుండా)</span>}
            {row.opted_out && <span className="rounded-full border border-destructive px-2 py-0.5 text-destructive">NO చెప్పారు</span>}
          </div>
          {row.email && <p className="break-all text-sm" translate="no">{row.email}</p>}
          <p className="text-sm">{row.phone ? <span translate="no">+91 {row.phone}</span> : <span className="font-bold text-destructive">మొబైల్ నంబర్ ఇవ్వలేదు</span>}{row.town && ` · ${row.town}`}</p>
          <p className="text-xs text-muted-foreground">
            {row.last_update_day ? `చివరి అప్‌డేట్: ${new Date(row.last_update_day).toLocaleDateString('te-IN', { day: 'numeric', month: 'short' })} · ${UPDATE[row.last_update_kind ?? ''] ?? 'పని అలర్ట్'}` : row.phone && !row.opted_out ? 'రేపు ఉదయం నుండి రోజూ అప్‌డేట్స్ వెళ్తాయి' : 'వాట్సాప్ అప్‌డేట్స్ వెళ్ళవు (నంబర్ లేదు / NO)'}
          </p>
          {row.phone && <div className="grid grid-cols-2 gap-2">
            <Button asChild variant="outline" size="sm" className="min-h-10"><a href={`tel:+91${row.phone}`}><Phone aria-hidden="true" />ఫోన్</a></Button>
            <Button asChild variant="outline" size="sm" className="min-h-10"><a href={`https://wa.me/91${row.phone}`} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />వాట్సాప్<span className="sr-only"> (కొత్త ట్యాబ్‌లో)</span></a></Button>
          </div>}
          {row.user_id
            ? <InAppChat memberId={row.user_id} rangBell={!!row.bell} />
            : <p className="text-xs text-muted-foreground">యాప్ ఖాతా ఇంకా లేదు (వాట్సాప్ లో మాత్రమే Hi పంపారు), అందుకే యాప్ చాట్ వెళ్లదు.</p>}
        </li>;
      })}
    </ul>
  </section>;
}
