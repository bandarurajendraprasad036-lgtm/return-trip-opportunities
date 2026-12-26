import { useEffect, useId, useRef, useState } from 'react';
import { Bot, MessageCircle, SendHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { ADMIN_WHATSAPP } from '@/components/AboutDialog';
import { askAssistant } from '@/lib/assistant.functions';
import { askFamily } from '@/lib/family-assistant.functions';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { askedLine, NUMBER_REQUEST_SENT, type CommunityAsk } from '@/lib/village-contacts';

type Message = { role: 'user' | 'assistant'; content: string };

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
  return askedLine(result?.asked) ?? NUMBER_REQUEST_SENT;
}

/** "నిర్వాహకుడితో మాట్లాడండి": a quick AI chat about using Gayatri One, with the Admin's WhatsApp always one tap away. */
export function AssistantDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const id = useId();
  const { data: me } = useMe();
  const [messages, setMessages] = useState<Message[]>([GREETING]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages, busy]);

  const ask = async (question: string) => {
    const text = question.trim().slice(0, 1000);
    if (!text || busy) return;
    const next = [...messages, { role: 'user' as const, content: text }];
    setMessages(next); setDraft(''); setError(''); setBusy(true);
    try {
      const numberReply = NUMBER_ASK.test(text) ? await askForNumber(text, Boolean(me)) : null;
      const reply = numberReply ?? (await askAssistant({ data: { messages: next.filter(message => message !== GREETING).slice(-12) } })).reply;
      setMessages([...next, { role: 'assistant', content: reply }]);
    } catch (failure) {
      const busyNow = failure instanceof Error && failure.message.includes('ASSISTANT_BUSY');
      setError(busyNow ? 'చాలా ప్రశ్నలు వచ్చాయి. కొద్దిసేపు ఆగి మళ్ళీ అడగండి, లేదా అడ్మిన్‌కు వాట్సప్ చేయండి.' : 'ఇప్పుడు జవాబు రాలేదు. మళ్ళీ ప్రయత్నించండి, లేదా అడ్మిన్‌కు వాట్సప్ చేయండి.');
    } finally { setBusy(false); }
  };

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="top-2 flex max-h-[min(90svh,calc(var(--keyboard-safe-height,100svh)-1rem))] translate-y-0 flex-col gap-3 sm:top-[50%] sm:translate-y-[-50%]">
      <div className="flex items-center gap-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-gold text-gold"><Bot className="size-5" aria-hidden="true" /></span>
        <div className="min-w-0">
          <DialogTitle className="text-lg text-gold" translate="no">గాయత్రి వన్ AI సహాయకుడు</DialogTitle>
          <DialogDescription className="text-xs">Gayatri One AI Assistant · తెలుగు / English</DialogDescription>
        </div>
      </div>

      <div className="flex min-h-40 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain rounded-lg border p-2" aria-live="polite" aria-label="సంభాషణ">
        {messages.map((message, index) => <p key={index}
          className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-base leading-relaxed ${message.role === 'user' ? 'self-end bg-primary text-primary-foreground' : 'self-start bg-muted text-foreground'}`}>
          <span className="sr-only">{message.role === 'user' ? 'మీరు: ' : 'సహాయకుడు: '}</span>{message.content}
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

      <Button asChild variant="outline" className="min-h-11">
        <a href={ADMIN_WHATSAPP} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />అడ్మిన్‌కు వాట్సప్ చేయండి</a>
      </Button>
    </DialogContent>
  </Dialog>;
}
