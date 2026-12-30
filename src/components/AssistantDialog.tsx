import { useEffect, useId, useRef, useState } from 'react';
import { Bot, SendHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useQuery } from '@tanstack/react-query';
import { askAssistant, askOrgChat } from '@/lib/assistant.functions';
import { ADMIN_RECEIVED, LOGIN_FOR_ADMIN, ORG_CHAT_CLOSING, QUICK_HELP, QUICK_HELP_NOTE } from '@/lib/org-chat-help';
import { OrgChatWelcome } from '@/components/OrgChatWelcome';
import { ESCALATED_LINE, LOGIN_TO_ESCALATE, escalationFor } from '@/lib/admin-escalation';
import { escalateToAdmin } from '@/lib/admin-escalation.functions';
import { askFamily } from '@/lib/family-assistant.functions';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { askedLine, NUMBER_REQUEST_SENT, type CommunityAsk } from '@/lib/village-contacts';
import { SHARE_POSTER_MESSAGE } from '@/lib/wrong-question';

type Message = { role: 'user' | 'assistant'; content: string; at?: number; admin?: boolean };
type ThreadRow = { id: string; sender: string; body: string; created_at: string };

/** The last 12 lines (no greeting) go to the AI, so it understands the conversation. */
const history = (messages: Message[]) => messages.filter(message => message !== GREETING).slice(-12).map(({ role, content }) => ({ role, content: content.slice(0, 1000) }));

const SUGGESTIONS = [
  'గంట ఎలా కొట్టాలి?',
  'మెంబర్‌షిప్ ప్లాన్లు ఏమిటి?',
  'రిటర్న్ ట్రిప్ ఎలా పోస్ట్ చేయాలి?',
  'How does voting work?',
];

const GREETING: Message = { role: 'assistant', content: 'నమస్కారం! నేను గాయత్రి వన్ AI సహాయకుడిని. గంట, ప్లాన్లు, రిటర్న్ ట్రిప్స్, లోకల్ కార్లు, పోస్ట్ చేయడం, ఓటింగ్ — ఏదైనా అడగండి. Ask in Telugu or English.' };

const NUMBER_ASK = /నంబర్|నెంబర్|నంబరు|కావాలి|కావాలా|ఫోన్|number|kavali|kaavali|contact/i;

type Revealed = { contacts?: { name?: string | null; phone?: string | null }[]; asked?: CommunityAsk };

/**
 * "మంచిర్యాలలో ప్లంబర్ నంబర్ కావాలి": numbers already in Gayatri One are given straight away; with none, the members
 * of that area are asked (the same request as the service search) and the owner's reply is shown.
 * null = not a service-number question, so the normal assistant answers.
 */
async function askForNumber(text: string, signedIn: boolean): Promise<string | null> {
  const understood = await askFamily({ data: { message: text.slice(0, 500) } });
  if (understood.action.type !== 'share_gate' || understood.action.kind !== 'service') return understood.intent === 'service' ? understood.reply : null;
  if (!signedIn) return 'నంబర్ కోసం ముందుగా పైన లాగిన్ అవ్వండి. లాగిన్ అయ్యాక మళ్ళీ అడగండి — వెంటనే మన యాప్‌లో అందరికీ రిక్వెస్ట్ పంపుతాం.';
  const { service, town } = understood.action;
  const { data, error } = await supabase.rpc('reveal_village_contacts', { _town: town, _kind: 'service', _category: service });
  if (error) throw error;
  const result = data as Revealed | null;
  const found = (result?.contacts ?? []).filter(contact => contact.phone);
  if (found.length) return [`${town} లో ${service} నంబర్లు:`, ...found.map(contact => `${contact.name ?? service}: ${contact.phone}`)].join('\n');
  // Numbers exist but the server keeps them hidden until the member shares: say so instead of hiding that they exist.
  if ((result?.contacts ?? []).length) return `🔒 ${town} లో ${service} నంబర్లు మా దగ్గర ఉన్నాయి. ${SHARE_POSTER_MESSAGE}\n👉 హోమ్ → బెల్ బోర్డ్ → సర్వీస్ ప్రొవైడర్లు లో "${service}" ఎంచుకుని, అక్కడ షేర్ బటన్ నొక్కండి.`;
  return askedLine(result?.asked) ?? NUMBER_REQUEST_SENT;
}

/**
 * "నిర్వాహకుడితో మాట్లాడండి" / Chat with Admin: the AI auto-bot answers everything about Gayatri One. No admin number
 * and no audio/video call here; only money or urgent messages are passed to the Admin dashboard.
 */
export function AssistantDialog({ open, onOpenChange, welcome = false }: { open: boolean; onOpenChange: (open: boolean) => void; welcome?: boolean }) {
  const id = useId();
  const { data: me } = useMe();
  const [messages, setMessages] = useState<Message[]>([GREETING]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef<HTMLDivElement>(null);

  const [openedAt] = useState(() => Date.now());
  // "మా సంస్థతో చాట్" for a signed-in member: earlier messages and every admin reply (checked every 10 s while open).
  const thread = useQuery({
    queryKey: ['org-chat-thread', me?.id],
    enabled: open && welcome && !!me?.id,
    refetchInterval: 10_000,
    queryFn: async () => {
      const { data, error: failed } = await supabase.from('org_chat_messages').select('id,sender,body,created_at')
        .eq('member_id', me!.id).order('created_at', { ascending: false }).limit(60);
      if (failed) throw failed;
      return (data as ThreadRow[]).reverse();
    },
  });
  // This visit's lines live in `messages`; from the saved thread only older lines and admin replies are added.
  const saved: Message[] = (thread.data ?? []).flatMap(row => {
    const at = Date.parse(row.created_at);
    if (row.sender !== 'admin' && at >= openedAt) return [];
    return [{ role: row.sender === 'member' ? 'user' as const : 'assistant' as const, content: row.body, at, admin: row.sender === 'admin' }];
  });
  const shown = [...saved, ...messages].sort((a, b) => (a === GREETING ? -1 : b === GREETING ? 1 : (a.at ?? 0) - (b.at ?? 0)));

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages, busy, saved.length]);

  /** A ready answer from org-chat-help: instant, no AI credits, nothing sent anywhere. */
  const quickAnswer = (question: string, answer: string) => {
    const now = Date.now();
    setMessages(current => [...current, { role: 'user', content: question, at: now }, { role: 'assistant', content: answer, at: now + 1 }]);
  };

  const ask = async (question: string) => {
    const text = question.trim().slice(0, 1000);
    if (!text || busy) return;
    const next = [...messages, { role: 'user' as const, content: text, at: Date.now() }];
    setMessages(next); setDraft(''); setError(''); setBusy(true);
    // Money and urgent matters also go to the Admin dashboard; it runs beside the answer so the member is never kept waiting.
    const escalation = escalationFor(text);
    const escalated = escalation && me ? escalateToAdmin({ data: { message: text } }).then(r => r.escalated, () => false) : Promise.resolve(false);
    const orgChat = welcome && !!me;
    try {
      const numberReply = NUMBER_ASK.test(text) ? await askForNumber(text, Boolean(me)) : null;
      // Signed in: the message is saved and rings the admin; with no AI answer it has still reached the admin.
      const reply = orgChat
        ? numberReply ?? (await askOrgChat({ data: { messages: history(next), answered: false } })).reply ?? ADMIN_RECEIVED
        : numberReply ?? (await askAssistant({ data: { messages: history(next) } })).reply;
      if (orgChat && numberReply) void askOrgChat({ data: { messages: history(next), answered: true } }).catch(() => {});
      const note = !escalation ? '' : !me ? LOGIN_TO_ESCALATE : (await escalated) ? ESCALATED_LINE : '';
      setMessages([...next, { role: 'assistant', content: note ? `${reply}\n\n${note}` : reply, at: Date.now() }]);
      if (orgChat) void thread.refetch();
    } catch (failure) {
      const busyNow = failure instanceof Error && failure.message.includes('ASSISTANT_BUSY');
      const sent = escalation && me && await escalated;
      const guestNote = welcome && !me ? `\n${LOGIN_FOR_ADMIN}` : '';
      setError(sent ? ESCALATED_LINE : busyNow ? 'చాలా ప్రశ్నలు వచ్చాయి. కొద్దిసేపు ఆగి మళ్ళీ అడగండి.' : `ఇప్పుడు జవాబు రాలేదు. మళ్ళీ ప్రయత్నించండి.${guestNote}`);
    } finally { setBusy(false); }
  };

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="top-2 flex max-h-[min(90svh,calc(var(--keyboard-safe-height,100svh)-1rem))] translate-y-0 flex-col gap-3 sm:top-[50%] sm:translate-y-[-50%]">
      <div className="flex items-center gap-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-gold text-gold"><Bot className="size-5" aria-hidden="true" /></span>
        <div className="min-w-0">
          <DialogTitle className="text-lg text-gold" translate="no">{welcome ? 'గాయత్రి వన్ · మా సంస్థతో చాట్' : 'గాయత్రి వన్ AI సహాయకుడు'}</DialogTitle>
          <DialogDescription className="text-xs">{welcome ? 'ఇక్కడే జవాబు వస్తుంది · తెలుగు / English' : 'Gayatri One AI Assistant · తెలుగు / English'}</DialogDescription>
        </div>
      </div>

      <div className="flex min-h-40 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain rounded-lg border p-2" aria-live="polite" aria-label="సంభాషణ">
        {welcome && <OrgChatWelcome onNavigate={() => onOpenChange(false)} />}
        {welcome && <section aria-labelledby={`${id}-quick`} className="flex flex-col gap-2 rounded-2xl border p-3">
          <h3 id={`${id}-quick`} className="text-sm font-bold">తరచుగా అడిగే ప్రశ్నలు · టచ్ చేస్తే పూర్తి వివరాలు</h3>
          <div className="flex flex-col gap-2">
            {QUICK_HELP.map(item => <Button key={item.question} type="button" variant="outline" className="h-auto min-h-11 justify-start whitespace-normal px-3 py-2 text-left text-sm font-bold leading-snug"
              onClick={() => quickAnswer(item.question, item.answer)}>{item.question}</Button>)}
          </div>
          <p className="text-pretty text-sm leading-relaxed">{QUICK_HELP_NOTE}</p>
          <p className="text-pretty text-sm font-bold leading-relaxed text-gold">{ORG_CHAT_CLOSING}</p>
        </section>}
        {shown.map((message, index) => <p key={`${message.at ?? 0}-${index}`}
          className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-base leading-relaxed ${message.role === 'user' ? 'self-end bg-primary text-primary-foreground' : message.admin ? 'self-start border-2 border-gold bg-muted text-foreground' : 'self-start bg-muted text-foreground'}`}>
          {message.admin
            ? <span className="block text-sm font-extrabold text-gold">అడ్మిన్ రిప్లై:</span>
            : <span className="sr-only">{message.role === 'user' ? 'మీరు: ' : 'సహాయకుడు: '}</span>}
          {message.content}
        </p>)}
        {busy && <p role="status" className="self-start rounded-2xl bg-muted px-3 py-2 text-base text-muted-foreground">ఆలోచిస్తోంది…</p>}
        <div ref={end} />
      </div>

      {messages.length === 1 && <div className="flex flex-wrap gap-2" aria-label="ప్రశ్నల సూచనలు">
        {SUGGESTIONS.map(question => <Button key={question} type="button" variant="outline" className="h-auto min-h-10 whitespace-normal px-3 text-sm" onClick={() => void ask(question)}>{question}</Button>)}
      </div>}

      {error && <p role="alert" className="text-sm leading-relaxed">{error}</p>}

      <form className="flex items-end gap-2" onSubmit={event => { event.preventDefault(); void ask(draft); }}>
        <label htmlFor={`${id}-q`} className="sr-only">మీ ప్రశ్న</label>
        <Textarea id={`${id}-q`} rows={2} maxLength={1000} value={draft} onChange={event => setDraft(event.target.value)} placeholder="మీ ప్రశ్న టైప్ చేయండి…"
          className="min-h-12 flex-1 resize-none text-base"
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
            event.preventDefault(); void ask(draft);
          }} />
        <Button type="submit" size="icon" className="size-12 shrink-0" disabled={busy || !draft.trim()} aria-label="పంపండి · Send"><SendHorizontal aria-hidden="true" /></Button>
      </form>
      <p className="text-pretty text-xs leading-relaxed text-muted-foreground">డబ్బులు లేదా అత్యవసర విషయం అయితే ఇక్కడే రాయండి — అది అడ్మిన్ డ్యాష్‌బోర్డ్‌కు వెళ్తుంది.</p>
    </DialogContent>
  </Dialog>;
}
