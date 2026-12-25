import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Camera, Mic, Phone, Square, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AvatarPhotoDialog } from '@/components/AvatarPhotoDialog';
import { useCustomAvatar } from '@/lib/custom-avatar';
import type { AskStart } from '@/components/HomeAsk';
import { askFamily, familyHello, forgetFamilyMemories } from '@/lib/family-assistant.functions';
import { toast } from 'sonner';
import type { ServiceContact } from '@/lib/family-assistant';
import { AVATAR_NAME, AVATAR_PHOTO, avatarFor, familyGreeting, type MemberGender } from '@/lib/family-voice';
import type { ActionOutcome } from '@/lib/family-actions';
import { useMe } from '@/lib/session';
import { useFamilyVoice } from '@/lib/use-family-voice';

type Turn = { role: 'user' | 'assistant'; content: string };

const STATUS: Record<string, string> = {
  speaking: 'మాట్లాడుతున్నాను…',
  listening: 'వింటున్నాను… చెప్పు',
  thinking: 'ఆలోచిస్తున్నాను…',
  idle: 'మైక్ నొక్కి మాట్లాడు',
};

const failureText = (error: unknown) => {
  const text = error instanceof Error ? error.message : String(error ?? '');
  if (text.includes('ASSISTANT_BUSY')) return 'చాలా మంది ఒకేసారి అడుగుతున్నారు. కొంచెం సేపు ఆగి మళ్ళీ అడుగు.';
  return 'క్షమించు, ఇప్పుడు జవాబు రాలేదు. ఇంటర్నెట్ చూసి మళ్ళీ అడుగు.';
};

/**
 * Talking family avatar under the home search bar. Men get the female avatar and voice; women and transgender
 * members get the male avatar and voice. Free browser speech only (no paid voice / video API).
 */
export function FamilyAvatarCard({ start, onClose }: { start: AskStart; onClose: () => void }) {
  const { data: me } = useMe();
  const gender = (me?.profile?.gender ?? null) as MemberGender;
  const custom = useCustomAvatar();
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoRule, setPhotoRule] = useState(false);
  // The member's own photo (kept only on this phone) speaks with the voice they chose for it.
  const avatar = custom?.voice ?? avatarFor(gender);
  const voice = useFamilyVoice(avatar);
  const avatarName = custom ? (custom.name || 'నా ఆత్మీయులు') : AVATAR_NAME[avatar];
  const avatarPhoto = custom?.photo ?? AVATAR_PHOTO[avatar];
  const [turns, setTurns] = useState<Turn[]>([]);
  const [reply, setReply] = useState('');
  const [contacts, setContacts] = useState<ServiceContact[]>([]);
  const [link, setLink] = useState<ActionOutcome['link'] | null>(null);
  const [error, setError] = useState('');
  const greeted = useRef(false);
  const busy = useRef(false);
  const queued = useRef<string | null>(null);
  const handled = useRef(0);

  const ask = async (question: string) => {
    if (!question.trim()) return;
    // A new question cuts the current answer short instead of waiting for it.
    voice.stopSpeaking();
    if (busy.current) { queued.current = question; return; }
    busy.current = true;
    setError(''); setContacts([]); setLink(null);
    voice.setState('thinking');
    const history = turns.slice(-6);
    setTurns(list => [...list, { role: 'user', content: question }]);
    try {
      const answer = await askFamily({ data: { message: question, history, customPhoto: !!custom } });
      setReply(answer.reply);
      if (answer.action.type === 'services_found') setContacts(answer.action.contacts);
      // Personal / vulgar talk with an official photo: say the rule and open the "+" photo box right away.
      if (answer.action.type === 'change_photo') { setPhotoRule(true); setPhotoOpen(true); }
      setTurns(list => [...list, { role: 'assistant', content: answer.reply }]);
      voice.setState('idle');
      const speaking = voice.speak(answer.reply);
      const { runFamilyAction } = await import('@/lib/family-actions');
      const outcome = await runFamilyAction(answer.action, !!me);
      await speaking;
      if (outcome) {
        setReply(current => `${current}\n\n${outcome.say}`);
        if (outcome.link) setLink(outcome.link);
        await voice.speak(outcome.say);
      }
    } catch (failure) {
      voice.setState('idle');
      const message = failureText(failure);
      setError(message);
      void voice.speak(message);
    } finally {
      busy.current = false;
      const next = queued.current;
      queued.current = null;
      if (next) void ask(next);
    }
  };

  const talk = async () => {
    setError('');
    try {
      const said = await voice.listen();
      if (said) await ask(said);
      else setError('ఏమీ వినిపించలేదు. మైక్ నొక్కి మళ్ళీ చెప్పు, లేదా పైన టైప్ చేయి.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'మైక్ పని చేయలేదు'); }
  };

  // Each search / mic tap on the bar starts here once.
  useEffect(() => {
    if (handled.current === start.id) return;
    handled.current = start.id;
    void (async () => {
      if (!greeted.current) {
        greeted.current = true;
        let hello = familyGreeting(gender, me?.profile?.full_name);
        if (me) {
          // A remembered family note ("అబ్బాయి పరీక్షలు…") turns into a loving follow-up; never wait long for it.
          const memory = await Promise.race([familyHello(), new Promise<null>(resolve => setTimeout(() => resolve(null), 2500))]).catch(() => null);
          if (memory?.followUp) hello = `${hello} ${memory.followUp}`;
        }
        setReply(hello);
        if (start.mode === 'voice') await voice.speak(hello);
        else void voice.speak(hello);
      }
      if (start.mode === 'text') await ask(start.text);
      else if (voice.canListen) await talk();
      else setError('ఈ బ్రౌజర్‌లో మైక్ పని చేయదు. పైన టైప్ చేసి అడుగు.');
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per new start
  }, [start.id]);

  const forget = async () => {
    try {
      await forgetFamilyMemories();
      toast.success('సరే, నువ్వు చెప్పిన కుటుంబ విషయాలన్నీ మర్చిపోయాను');
    } catch { toast.error('ఇప్పుడు కుదరలేదు. మళ్ళీ ప్రయత్నించు'); }
  };

  const stop = () => { voice.stopSpeaking(); voice.stopListening(); };
  const close = () => { stop(); onClose(); };
  const state = voice.state;
  const active = state === 'speaking' || state === 'listening';

  return <section aria-label={`${avatarName} — మీ AI కుటుంబ సహాయకులు`} className="flex flex-col gap-3 rounded-2xl border-2 border-gold bg-royal p-4 text-on-royal">
    <div className="flex items-start gap-4">
      <div className="flex shrink-0 flex-col items-center gap-2">
        <div className="avatar-waves" data-state={state}>
          <img src={avatarPhoto} alt={`${avatarName} ఫోటో`} width={88} height={88} className="size-22 rounded-full object-cover" />
        </div>
        <button type="button" onClick={() => setPhotoOpen(true)}
          className="flex min-h-9 items-center gap-1 rounded-full border border-gold px-2.5 text-xs font-bold text-gold focus-visible:outline-2 focus-visible:outline-gold">
          <Camera className="size-3.5" aria-hidden="true" />ఫోటో మార్చుకోండి
        </button>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-lg font-extrabold text-gold">{avatarName}</p>
          <button type="button" onClick={close} aria-label="మూసివేయండి" className="grid size-9 place-items-center rounded-full border border-gold text-gold focus-visible:outline-2 focus-visible:outline-gold">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <p className="flex items-center gap-2 text-sm" aria-live="polite">
          <span className="avatar-bars" data-on={active} aria-hidden="true"><span /><span /><span /><span /></span>
          {STATUS[state]}
        </p>
        {state === 'listening' && voice.heard && <p className="text-sm italic">"{voice.heard}"</p>}
      </div>
    </div>

    {reply && <p className="whitespace-pre-line text-pretty text-base leading-relaxed" aria-live="polite">{reply}</p>}

    {contacts.length > 0 && <ul className="flex flex-col gap-2" aria-label="నంబర్లు">
      {contacts.map(contact => <li key={contact.userId} className="flex items-center justify-between gap-2 rounded-xl border border-gold p-2">
        <span className="min-w-0">
          <span className="block truncate font-bold">{contact.name}</span>
          <span className="block truncate text-sm">{contact.service} · {contact.town}</span>
        </span>
        {contact.phone
          ? <a href={`tel:+91${contact.phone}`} className="flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-gold px-3 font-bold text-royal"><Phone className="size-4" aria-hidden="true" />{contact.phone}</a>
          : <Link to="/profile/$userId" params={{ userId: contact.userId }} className="min-h-11 shrink-0 content-center rounded-full border border-gold px-3 text-sm font-bold text-gold">ప్రొఫైల్</Link>}
      </li>)}
    </ul>}

    {link && <Button asChild variant="outline" className="min-h-11 self-start border-gold text-gold"><Link to={link.to}>{link.label}</Link></Button>}
    {error && <p role="alert" className="rounded-lg border border-destructive p-2 text-sm leading-relaxed">{error}</p>}

    <div className="flex items-center gap-2">
      <Button type="button" onClick={() => void talk()} disabled={state === 'thinking' || state === 'listening'} className="min-h-12 flex-1 gap-2 bg-gold text-base font-bold text-royal hover:bg-gold">
        <Mic className="size-5" aria-hidden="true" />{state === 'listening' ? 'వింటున్నాను…' : 'మాట్లాడండి'}
      </Button>
      {active && <Button type="button" variant="outline" onClick={stop} className="min-h-12 gap-2 border-gold text-gold"><Square className="size-4" aria-hidden="true" />ఆపు</Button>}
    </div>
    <p className="text-xs leading-relaxed text-muted-foreground">
      {me ? 'నువ్వు చెప్పే కుటుంబ విషయాలు (పిల్లల చదువు, పరీక్షలు వంటివి) గుర్తుంచుకుని మళ్ళీ ఆప్యాయంగా అడుగుతాను. ' : ''}
      ఉచిత బ్రౌజర్ వాయిస్ వాడుతున్నాం. అందరి భద్రత కోసం చట్టవిరుద్ధమైన విషయాల గురించిన మాటలు నిర్వాహకులకు తెలియజేయబడతాయి.
    </p>
    <AvatarPhotoDialog open={photoOpen} onOpenChange={value => { setPhotoOpen(value); if (!value) setPhotoRule(false); }}
      current={custom} defaultVoice={avatarFor(gender)} rule={photoRule} />
    {me && <button type="button" onClick={() => void forget()} className="min-h-11 self-start text-sm font-bold text-gold underline underline-offset-4">నా విషయాలు మర్చిపో · Forget what I shared</button>}
  </section>;
}
