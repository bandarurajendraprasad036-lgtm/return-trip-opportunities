import { useEffect, useId, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BellRing, MessagesSquare, SendHorizontal, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { ORG_CHAT_BELL_KEY, isImportantMessage, orgChatBellOn } from '@/lib/org-chat-help';
import { deleteOrgChatMessages, replyToOrgChat } from '@/lib/org-chat.functions';

type Row = { id: string; member_id: string; sender: string; body: string; created_at: string };
type Person = { id: string; full_name: string | null; phone: string | null };
type Summary = { latest: Row; important: boolean };

const SENDER_LABEL: Record<string, string> = { member: 'సభ్యులు', ai: 'AI జవాబు', admin: 'మీరు (అడ్మిన్)' };
const time = (iso: string) => new Date(iso).toLocaleString('te-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Bell ON / OFF for "మా సంస్థతో చాట్" messages; ON and OFF are two buttons so the current state is clear. */
function OrgChatBellSwitch() {
  const qc = useQueryClient();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const setting = useQuery({
    queryKey: ['admin-org-chat-bell'],
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', ORG_CHAT_BELL_KEY).maybeSingle();
      if (error) throw error;
      return orgChatBellOn(data?.value);
    },
  });
  const save = async (on: boolean) => {
    if (setting.data === on) return;
    setBusy(true);
    const { error } = await supabase.from('app_settings').upsert({ key: ORG_CHAT_BELL_KEY, value: on ? 'on' : 'off', updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
    qc.setQueryData(['admin-org-chat-bell'], on);
    toast.success(on ? 'చాట్ బెల్ ON: కొత్త మెసేజ్ వస్తే బెల్ మోగుతుంది' : 'చాట్ బెల్ OFF: మెసేజ్‌లు ఇక్కడ సేవ్ అవుతాయి, బెల్ మోగదు');
  };
  const on = setting.data;
  return <div className="flex items-center justify-between gap-3 rounded-lg border-2 border-gold p-3">
    <div className="flex min-w-0 flex-col gap-0.5">
      <span id={`${id}-label`} className="flex items-center gap-1.5 text-base font-bold"><BellRing className="size-5 shrink-0 text-gold" aria-hidden="true" />చాట్ బెల్ · Bell {on === undefined ? '…' : on ? 'ON' : 'OFF'}</span>
      <span className="text-sm leading-relaxed text-muted-foreground">సభ్యులు చాట్‌లో మెసేజ్ పంపిన ప్రతిసారీ మీ ఫోన్‌కు బెల్ (AI జవాబు ఇచ్చినా సరే).</span>
    </div>
    <div role="group" aria-labelledby={`${id}-label`} className="grid shrink-0 grid-cols-2 gap-1">
      <Button type="button" size="sm" variant={on ? 'default' : 'outline'} aria-pressed={on === true} disabled={busy || on === undefined} className="h-10 min-w-16" onClick={() => void save(true)}>ON</Button>
      <Button type="button" size="sm" variant={on === false ? 'destructive' : 'outline'} aria-pressed={on === false} disabled={busy || on === undefined} className="h-10 min-w-16" onClick={() => void save(false)}>OFF</Button>
    </div>
  </div>;
}

function MoneyBadge() {
  return <span className="shrink-0 rounded-full border-2 border-gold bg-destructive px-2 py-0.5 text-xs font-bold text-destructive-foreground">💰 IMPORTANT / MONEY</span>;
}

/** Reply box: the reply is saved in the member's in-app chat (no WhatsApp) and a free web push bell goes to them. */
function ReplyBox({ member, compact = false }: { member: string; compact?: boolean }) {
  const id = useId();
  const qc = useQueryClient();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const send = async () => {
    const message = draft.trim();
    if (!message || sending) return;
    setSending(true);
    try {
      await replyToOrgChat({ data: { memberId: member, message } });
      setDraft('');
      toast.success('రిప్లై సభ్యుని యాప్ చాట్‌కు వెళ్లింది');
      await Promise.all([qc.invalidateQueries({ queryKey: ['admin-org-chat', member] }), qc.invalidateQueries({ queryKey: ['admin-org-chats'] })]);
    } catch {
      toast.error('రిప్లై వెళ్లలేదు. మళ్ళీ ప్రయత్నించండి');
    } finally { setSending(false); }
  };
  return <form className="flex items-end gap-2" onSubmit={event => { event.preventDefault(); void send(); }}>
    <label htmlFor={`${id}-reply`} className="sr-only">మీ రిప్లై</label>
    <Textarea id={`${id}-reply`} rows={compact ? 1 : 2} maxLength={1000} value={draft} onChange={event => setDraft(event.target.value)} placeholder="రిప్లై టైప్ చేయండి…"
      className="min-h-12 flex-1 resize-none text-base"
      onKeyDown={event => {
        if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
        event.preventDefault(); void send();
      }} />
    <Button type="submit" className="min-h-12 shrink-0" disabled={sending || !draft.trim()}><SendHorizontal aria-hidden="true" />{sending ? 'పంపుతున్నాం…' : 'పంపండి'}</Button>
  </form>;
}

function useDelete() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const run = async (data: { messageId: string } | { memberId: string } | { all: true }, question: string) => {
    if (busy || !window.confirm(question)) return false;
    setBusy(true);
    try {
      const { deleted } = await deleteOrgChatMessages({ data });
      toast.success(`${deleted} మెసేజ్‌లు తీసేశాం`);
      await qc.invalidateQueries({ queryKey: ['admin-org-chat'] });
      await qc.invalidateQueries({ queryKey: ['admin-org-chats'] });
      return true;
    } catch {
      toast.error('తీసేయలేకపోయాం. మళ్ళీ ప్రయత్నించండి');
      return false;
    } finally { setBusy(false); }
  };
  return { busy, run };
}

function Thread({ member, person, onBack }: { member: string; person: Person | undefined; onBack: () => void }) {
  const end = useRef<HTMLDivElement>(null);
  const remove = useDelete();
  const thread = useQuery({
    queryKey: ['admin-org-chat', member],
    refetchInterval: 5000,
    queryFn: async () => {
      const { data, error } = await supabase.from('org_chat_messages').select('id,member_id,sender,body,created_at')
        .eq('member_id', member).order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      return (data as Row[]).reverse();
    },
  });
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [thread.data?.length]);

  const name = person?.full_name?.trim() || 'సభ్యులు';
  return <div className="flex flex-col gap-3">
    <div className="flex items-center gap-2">
      <Button type="button" variant="ghost" size="icon" aria-label="అన్ని చాట్‌లకు వెనక్కి" onClick={onBack}><ArrowLeft aria-hidden="true" /></Button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-bold" translate="no">{name}</p>
        {person?.phone && <a href={`tel:${person.phone}`} className="text-sm text-muted-foreground underline underline-offset-2" translate="no">{person.phone}</a>}
      </div>
      <Button type="button" variant="destructive" size="sm" className="min-h-10 shrink-0" disabled={remove.busy || !thread.data?.length}
        onClick={() => void remove.run({ memberId: member }, `${name} గారి చాట్ మొత్తం తీసేయాలా?`).then(done => { if (done) onBack(); })}>
        <Trash2 aria-hidden="true" />ఈ చాట్ Delete All
      </Button>
    </div>
    <div className="flex max-h-[60svh] min-h-40 flex-col gap-2 overflow-y-auto overscroll-contain rounded-lg border p-2" aria-live="polite" aria-label={`${name} తో చాట్`}>
      {thread.isPending && <p role="status">చాట్ వస్తోంది…</p>}
      {thread.isError && <p role="alert">చాట్ రాలేదు</p>}
      {thread.data?.map(row => {
        const important = row.sender === 'member' && isImportantMessage(row.body);
        return <div key={row.id}
          className={`flex max-w-[88%] flex-col gap-1 rounded-2xl px-3 py-2 ${row.sender === 'admin' ? 'self-end bg-primary text-primary-foreground' : row.sender === 'ai' ? 'self-start border bg-card text-foreground' : 'self-start bg-muted text-foreground'} ${important ? 'border-2 border-destructive' : ''}`}>
          <span className="flex items-center gap-2 text-xs font-bold opacity-90">{SENDER_LABEL[row.sender] ?? row.sender} · {time(row.created_at)}{important && <MoneyBadge />}</span>
          <p className="whitespace-pre-wrap break-words text-base leading-relaxed" translate="no">{row.body}</p>
          <Button type="button" variant="ghost" size="sm" className="h-8 self-end px-2 text-xs" disabled={remove.busy}
            onClick={() => void remove.run({ messageId: row.id }, 'ఈ ఒక్క మెసేజ్ తీసేయాలా?')}>
            <Trash2 className="size-3.5" aria-hidden="true" />Delete
          </Button>
        </div>;
      })}
      <div ref={end} />
    </div>
    <ReplyBox member={member} />
  </div>;
}

/**
 * Admin panel: every member's "మా సంస్థతో చాట్" thread (member, AI and admin lines), the Bell ON / OFF switch, a reply
 * box under each chat, single / thread / Delete All, and money or urgent chats pinned on top with a MONEY badge. A chat
 * bell opens /admin?chat=<member>, which lands straight in that member's thread.
 */
export function AdminOrgChats({ openMember, onOpenMember }: { openMember?: string | undefined; onOpenMember: (member: string | undefined) => void }) {
  const { data: me } = useMe();
  const id = useId();
  const section = useRef<HTMLElement>(null);
  const remove = useDelete();
  const list = useQuery({
    queryKey: ['admin-org-chats'],
    enabled: !!me?.isAdmin,
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('org_chat_messages').select('id,member_id,sender,body,created_at').order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      const threads = new Map<string, Summary>();
      for (const row of data as Row[]) {
        const summary = threads.get(row.member_id) ?? { latest: row, important: false };
        if (row.sender === 'member' && isImportantMessage(row.body)) summary.important = true;
        threads.set(row.member_id, summary);
      }
      const ids = [...threads.keys()];
      const people = ids.length ? await supabase.from('profiles').select('id,full_name,phone').in('id', ids) : { data: [] as Person[], error: null };
      if (people.error) throw people.error;
      const sorted = [...threads.values()].sort((a, b) => Number(b.important) - Number(a.important));
      return { threads: sorted, people: new Map((people.data as Person[]).map(person => [person.id, person])) };
    },
  });
  useEffect(() => { if (openMember) section.current?.scrollIntoView({ block: 'start' }); }, [openMember]);
  if (!me?.isAdmin) return null;

  const people = list.data?.people;
  return <section ref={section} id="admin-org-chats" aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id={`${id}-title`} className="flex items-center gap-2 text-xl font-bold"><MessagesSquare className="size-6 text-gold" aria-hidden="true" />మా సంస్థతో చాట్ · సభ్యుల మెసేజ్‌లు</h2>
      {!openMember && <Button type="button" variant="destructive" size="sm" className="min-h-10" disabled={remove.busy || !list.data?.threads.length}
        onClick={() => void remove.run({ all: true }, 'అందరి చాట్ మెసేజ్‌లు ఒకేసారి తీసేయాలా? ఇది తిరిగి రాదు.')}>
        <Trash2 aria-hidden="true" />Delete All
      </Button>}
    </div>
    <OrgChatBellSwitch />
    {openMember
      ? <Thread member={openMember} person={people?.get(openMember)} onBack={() => onOpenMember(undefined)} />
      : <>
        {list.isPending && <p role="status">చాట్‌లు వస్తున్నాయి…</p>}
        {list.isError && <p role="alert">చాట్‌లు రాలేదు</p>}
        {list.data && !list.data.threads.length && <p className="text-sm text-muted-foreground">ఇంకా ఎవరూ చాట్‌లో మెసేజ్ పంపలేదు.</p>}
        <ul className="flex flex-col gap-3">
          {list.data?.threads.map(({ latest: row, important }) => {
            const person = people?.get(row.member_id);
            const waiting = row.sender === 'member' || row.sender === 'ai';
            return <li key={row.member_id} className={`flex flex-col gap-2 rounded-lg p-3 ${important ? 'border-4 border-gold bg-destructive/10' : 'border'}`}>
              <button type="button" onClick={() => onOpenMember(row.member_id)}
                className="flex min-h-12 w-full flex-col gap-0.5 rounded-md text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="truncate font-bold" translate="no">{person?.full_name?.trim() || 'సభ్యులు'}{person?.phone ? ` · ${person.phone}` : ''}</span>
                  <span className="flex flex-wrap gap-1">
                    {important && <MoneyBadge />}
                    {waiting && <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">రిప్లై కావాలి</span>}
                  </span>
                </span>
                <span className="line-clamp-2 text-sm text-muted-foreground" translate="no">{SENDER_LABEL[row.sender] ?? row.sender}: {row.body}</span>
                <span className="text-xs text-muted-foreground">{time(row.created_at)} · పూర్తి చాట్ / Delete కోసం నొక్కండి</span>
              </button>
              <ReplyBox member={row.member_id} compact />
            </li>;
          })}
        </ul>
      </>}
  </section>;
}
