import { useEffect, useId, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Camera, CircleCheck, List, Lock, Mic, Phone, SendHorizontal, Share2, Square } from 'lucide-react';
import { LIST_LABEL, type QuickListKind } from '@/lib/quick-pills';
import { BELL_FIRST, BELL_SIGNUP_EVENT, cleanSpoken, isRequestNotAnswer, missingSteps, parseMobile, readVoiceSignup, registerByVoice, saveVoiceSignup, SIGNUP_ASK, signupDoneLine, VOICE_LOGIN_EVENT, VOICE_REGISTERED_EVENT, type SignupStep } from '@/lib/voice-signup';
import { useHomeBellRung } from '@/lib/home-bell';
import { Button } from '@/components/ui/button';
import { AvatarPhotoDialog } from '@/components/AvatarPhotoDialog';
import { useCustomAvatar } from '@/lib/custom-avatar';
import type { AskStart } from '@/components/HomeAsk';
import { askFamily, familyHello, forgetFamilyMemories, unlockFamilyNumbers } from '@/lib/family-assistant.functions';
import { toast } from 'sonner';
import type { FamilyAction, ServiceContact, ShareGate } from '@/lib/family-assistant';
import { AVATAR_NAME, AVATAR_PHOTO, avatarFor, type AvatarGender, type MemberGender } from '@/lib/family-voice';
import { GREETING_COUNT, isFamilyLang, line, shareMessage, variedGreeting, type FamilyLang } from '@/lib/family-languages';
import type { ActionOutcome } from '@/lib/family-actions';
import { useLanguage } from '@/lib/language';
import { useMe } from '@/lib/session';
import { REOPEN_MIC_MS, useFamilyVoice } from '@/lib/use-family-voice';
import { telHref } from '@/lib/india-search';
import { setVoiceChoice, useVoiceChoice } from '@/lib/voice-choice';
import { GUIDE_THANKS, guideGreeting, nextGuide, type GuideState } from '@/lib/voice-guide';
import { typedMobile } from '@/lib/horoscope-offer';

type Turn = { role: 'user' | 'assistant'; content: string };

const STATUS: Record<string, string> = {
  speaking: 'మాట్లాడుతున్నాను…',
  listening: 'వింటున్నాను... మాట్లాడాక ఆపడానికి మళ్ళీ నొక్కండి',
  thinking: 'విన్నాను, ఆలోచిస్తున్నాను…',
  idle: 'మైక్ నొక్కి మాట్లాడండి',
};

const failureText = (error: unknown) => {
  const text = error instanceof Error ? error.message : String(error ?? '');
  if (text.includes('ASSISTANT_BUSY')) return 'చాలా మంది ఒకేసారి అడుగుతున్నారు. కొంచెం సేపు ఆగి మళ్ళీ అడగండి.';
  return 'క్షమించండి, ఇప్పుడు జవాబు రాలేదు. ఇంటర్నెట్ చూసి మళ్ళీ అడగండి.';
};

const VOICES: { value: AvatarGender; label: string }[] = [{ value: 'female', label: 'స్త్రీ గొంతు' }, { value: 'male', label: 'పురుష గొంతు' }];

/** The full list a quick-tap pill belongs to, opened for the member's own town. */
function QuickListLink({ kind, town }: { kind: QuickListKind; town: string }) {
  const area = town.slice(0, 80);
  const className = 'min-h-11 self-start gap-2 border-gold text-gold';
  const label = <><List className="size-4" aria-hidden="true" />{LIST_LABEL[kind]}</>;
  if (kind === 'work-seeker' || kind === 'work-employer') return <Button asChild variant="outline" className={className}><Link to="/work" search={{ kind: kind === 'work-seeker' ? 'employer' : 'seeker', area }}>{label}</Link></Button>;
  if (kind === 'services') return <Button asChild variant="outline" className={className}><Link to="/services" search={{ view: 'providers', area }}>{label}</Link></Button>;
  return <Button asChild variant="outline" className={className}><Link to="/vehicles" search={{ category: kind, from: area, to: '' }}>{label}</Link></Button>;
}

/** After the share: the alert for this request (providers, the 100 town members, or route owners). */
function areaAlert(gate: ShareGate, listed: number): FamilyAction {
  if (gate.kind === 'vehicle' && gate.vehicle) return gate.vehicle;
  return listed ? { type: 'notify_providers', service: gate.service, area: gate.town } : { type: 'ask_town', category: gate.service, town: gate.town };
}

/**
 * Talking family avatar under the home search bar, in the member's language. Men get the female avatar and voice,
 * women and transgender members the male one, unless the member picks a voice. Microsoft Neural voices when the
 * free Azure key is set, else the free browser voice.
 */
/** "Yes, that number is right" in Telugu / English, said or typed. */
const CONFIRM_YES = /^(అవును|ఔను|అవునండి|అవునండీ|సరైనది|సరిగ్గా ఉంది|కరెక్ట్|హా|yes|yeah|correct|ok|okay)/iu;

export function FamilyAvatarCard({ start }: { start: AskStart | null }) {
  const { data: me } = useMe();
  const gender = (me?.profile?.gender ?? null) as MemberGender;
  const appLang = useLanguage();
  const lang: FamilyLang = isFamilyLang(appLang) ? appLang : 'te';
  // Photo and voice choices are admin-only; everyone else gets the avatar for their profile (male → female voice…).
  const isAdmin = !!me?.isAdmin;
  const savedCustom = useCustomAvatar();
  const custom = isAdmin ? savedCustom : null;
  const savedVoice = useVoiceChoice();
  const voiceChoice = isAdmin ? savedVoice : null;
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoRule, setPhotoRule] = useState(false);
  const [typed, setTyped] = useState('');
  const [micBlocked, setMicBlocked] = useState(false);
  const typeId = useId();
  const typeBox = useRef<HTMLInputElement>(null);
  const card = useRef<HTMLElement>(null);
  const avatar = voiceChoice ?? custom?.voice ?? avatarFor(gender);
  const voice = useFamilyVoice(avatar, lang);
  const avatarName = custom ? (custom.name || 'నా ఆత్మీయులు') : AVATAR_NAME[avatar];
  const avatarPhoto = custom?.photo ?? AVATAR_PHOTO[avatar];
  const [turns, setTurns] = useState<Turn[]>([]);
  const [reply, setReply] = useState('');
  const [contacts, setContacts] = useState<ServiceContact[]>([]);
  const [gate, setGate] = useState<{ action: ShareGate; lang: FamilyLang; thanks: boolean } | null>(null);
  // Mic conversation: "what do you need?" → the details → the quick-button request, closed with the thank-you line.
  const guide = useRef<GuideState | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [link, setLink] = useState<ActionOutcome['link'] | null>(null);
  const [error, setError] = useState('');
  const greetedOnce = useRef(false);
  const greetingTurn = useRef(Math.floor(Math.random() * GREETING_COUNT));
  const busy = useRef(false);
  const queued = useRef<string | null>(null);
  const handled = useRef(0);
  // Hands-free: once the member talks by voice, the mic reopens after every answer until they stop or go quiet.
  const handsFree = useRef(false);
  const quietListens = useRef(0);
  // New member: bell first, then name → mobile → work → town by voice; the account is saved right after.
  const signupSteps = useRef<SignupStep[]>([]);
  const signupName = useRef('');
  const homeBellRung = useHomeBellRung();
  /** The "ring the bell first" line was said once already this visit. */
  const bellPrompted = useRef(false);

  const say = async (text: string) => {
    setReply(text);
    setTurns(list => [...list, { role: 'assistant', content: text }]);
    await voice.speak(text, 'te');
  };

  /** The members for this request were notified: shows the green banner above the typing box. */
  const [notified, setNotified] = useState(false);
  const results = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (contacts.length || notified || gate) results.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [contacts.length, notified, gate]);

  /** The registration question on screen now: the mobile one turns the typing box into a 10-digit keypad. */
  const [stepNow, setStepNow] = useState<SignupStep | null>(null);
  /** A 10-digit number heard or typed, waiting for "అవును" before it is saved. */
  const [pendingMobile, setPendingMobileState] = useState('');
  const pendingMobileRef = useRef('');
  const setPendingMobile = (mobile: string) => { pendingMobileRef.current = mobile; setPendingMobileState(mobile); };

  const signupAsk = (step: SignupStep) => { setStepNow(step); return say(SIGNUP_ASK[step](signupName.current)); };

  /** Step 1: someone not signed in touched the box or the mic: ring the bell first, then say the name. */
  const bellFirst = async () => {
    bellPrompted.current = true;
    greetedOnce.current = true;
    card.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    await say(BELL_FIRST);
  };
  const needsBellFirst = () => !me && !homeBellRung && !bellPrompted.current && !signupSteps.current.length;

  /** Starts the voice registration when a detail is still missing; false = already registered. */
  const startSignup = async () => {
    const draft = readVoiceSignup();
    const steps = missingSteps(!!me, me?.profile).filter(step => !draft?.[step]);
    if (!steps.length) {
      // Everything was already said earlier (e.g. the save failed): save it now.
      if (draft && (!me || missingSteps(true, me.profile).length)) { signupSteps.current = []; await finishSignup(); return true; }
      return false;
    }
    signupName.current = draft?.name?.split(/\s+/)[0] || me?.profile?.full_name?.trim().split(/\s+/)[0] || '';
    signupSteps.current = steps;
    greetedOnce.current = true;
    await signupAsk(steps[0]!);
    return true;
  };

  /** All four details told: save the account (new one when not signed in) and stay ready for the next question. */
  const finishSignup = async () => {
    const draft = readVoiceSignup() ?? { name: '', mobile: '', category: '', town: '' };
    voice.setState('thinking');
    const saved = await registerByVoice(draft).catch(() => ({ ok: false as const, reason: 'failed' as const }));
    voice.setState('idle');
    if (saved.ok) {
      window.dispatchEvent(new Event(VOICE_REGISTERED_EVENT));
      await say(signupDoneLine(signupName.current));
      return;
    }
    if (saved.reason === 'mobile_taken') {
      handsFree.current = false;
      await say('ఈ మొబైల్ నంబర్‌తో ఇప్పటికే అకౌంట్ ఉంది. మీ అకౌంట్‌లోకి WhatsApp కోడ్ లేదా Google తో లాగిన్ అవ్వండి — మీరు చెప్పిన వివరాలు అక్కడ సేవ్ అవుతాయి.');
      window.dispatchEvent(new Event(VOICE_LOGIN_EVENT));
      return;
    }
    if (saved.reason === 'login_needed') {
      handsFree.current = false;
      await say('మీ వివరాలు గుర్తుంచుకున్నాను. ఒక్కసారి Google లేదా WhatsApp కోడ్‌తో లాగిన్ అవ్వండి, వెంటనే నమోదవుతాయి.');
      window.dispatchEvent(new Event(VOICE_LOGIN_EVENT));
      return;
    }
    await say('క్షమించండి, ఇప్పుడు సేవ్ కాలేదు. మీ వివరాలు గుర్తుంచుకున్నాను, కొద్దిసేపట్లో మళ్ళీ గంట కొట్టండి.');
  };

  const answerSignup = async (said: string) => {
    const step = signupSteps.current[0]!;
    setTurns(list => [...list, { role: 'user', content: said }]);
    if (step === 'mobile') {
      const mobile = parseMobile(said);
      const waiting = pendingMobileRef.current;
      if (waiting && !mobile) {
        setPendingMobile('');
        if (!CONFIRM_YES.test(said.trim())) { await say('సరే, మళ్ళీ మీ 10 అంకెల మొబైల్ నంబర్ చెప్పండి లేదా టైప్ చేయండి.'); return; }
        saveVoiceSignup({ mobile: waiting });
      } else if (!mobile) {
        await say('క్షమించండి, నంబర్ సరిగ్గా రాలేదు. 10 అంకెల మొబైల్ నంబర్ ఒక్కొక్క అంకె చెప్పండి లేదా కింద టైప్ చేయండి.');
        return;
      } else {
        // Read back digit by digit; it is saved only after "అవును".
        setPendingMobile(mobile);
        await say(`మీ నంబర్ ${mobile.split('').join(' ')} — సరైనదేనా? సరైనది అయితే "అవును" అనండి లేదా కింద "అవును, సరైనది" నొక్కండి.`);
        return;
      }
    } else {
      const value = cleanSpoken(said, step === 'town' ? 80 : 60);
      if (Array.from(value).length < 2) { await signupAsk(step); return; }
      if (step === 'name') signupName.current = value.split(/\s+/)[0] ?? value;
      saveVoiceSignup({ [step]: value });
    }
    signupSteps.current = signupSteps.current.slice(1);
    const next = signupSteps.current[0];
    if (next) { await signupAsk(next); return; }
    setStepNow(null);
    await finishSignup();
  };

  /** Step 2: the bell above was rung and Allow pressed: the mic opens and the details are asked one by one. */
  const afterBell = async () => {
    voice.stopSpeaking();
    handsFree.current = voice.canListen && !micBlocked;
    quietListens.current = 0;
    bellPrompted.current = true;
    card.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    const asking = signupSteps.current.length ? (await signupAsk(signupSteps.current[0]!), true) : await startSignup();
    if (!asking || !signupSteps.current.length || !voice.canListen) return;
    await new Promise(resolve => setTimeout(resolve, REOPEN_MIC_MS));
    await talk(true);
  };
  const latestAfterBell = useRef(afterBell);
  latestAfterBell.current = afterBell;
  useEffect(() => {
    const onBell = () => { void latestAfterBell.current(); };
    window.addEventListener(BELL_SIGNUP_EVENT, onBell);
    return () => window.removeEventListener(BELL_SIGNUP_EVENT, onBell);
  }, []);

  const greet = async (wait: boolean) => {
    let hello = variedGreeting(lang, gender, me?.profile?.full_name, greetingTurn.current++);
    if (me && lang === 'te' && !greetedOnce.current) {
      // A remembered family note ("అబ్బాయి పరీక్షలు…") turns into a loving follow-up; never wait long for it.
      const memory = await Promise.race([familyHello(), new Promise<null>(resolve => setTimeout(() => resolve(null), 2500))]).catch(() => null);
      if (memory?.followUp) hello = `${hello} ${memory.followUp}`;
    }
    greetedOnce.current = true;
    setReply(hello);
    const speaking = voice.speak(hello);
    voice.prefetch(variedGreeting(lang, gender, me?.profile?.full_name, greetingTurn.current));
    voice.prefetch(line(lang, 'shareGate'));
    if (wait) await speaking;
  };

  /** Step 1 of the mic conversation: greeting by name and "what do you need?"; the mic opens right after. */
  const guideHello = async () => {
    const name = me?.profile?.full_name?.trim().split(/\s+/)[0] || readVoiceSignup()?.name?.split(/\s+/)[0] || '';
    const hello = guideGreeting(name);
    guide.current = { step: 'kind' };
    greetedOnce.current = true;
    setReply(hello);
    setTurns(list => [...list, { role: 'assistant', content: hello }]);
    voice.prefetch(line(lang, 'shareGate'));
    voice.prefetch(GUIDE_THANKS);
    await voice.speak(hello, 'te');
  };

  /** After the spoken answer has ended: reopen the mic for the next turn (a short pause frees the phone's audio). */
  const listenAgain = () => {
    if (!handsFree.current || !voice.canListen) return;
    setTimeout(() => { if (handsFree.current && !busy.current) void talk(true); }, REOPEN_MIC_MS);
  };

  const ask = async (spoken: string) => {
    if (!spoken.trim()) return;
    let question = spoken;
    let thanks = false;
    // A new question cuts the current answer short instead of waiting for it.
    voice.stopSpeaking();
    if (busy.current) { queued.current = question; return; }
    // A real question during registration is answered first; the pending registration question follows it.
    const pendingStep = signupSteps.current[0];
    const answerFirst = !!pendingStep && isRequestNotAnswer(question, pendingStep);
    if (pendingStep && !answerFirst) {
      busy.current = true;
      try { await answerSignup(question); } finally { busy.current = false; }
      listenAgain();
      return;
    }
    if (guide.current && !pendingStep) {
      const next = nextGuide(guide.current, question);
      if ('say' in next) {
        // Step 2: ask the details for this need (tonnage and route, or the town) and listen again.
        guide.current = next.state;
        busy.current = true;
        setTurns(list => [...list, { role: 'user', content: question }, { role: 'assistant', content: next.say }]);
        setReply(next.say);
        try { await voice.speak(next.say, 'te'); } finally { busy.current = false; }
        listenAgain();
        return;
      }
      guide.current = null;
      // Step 3: the quick-button request with the details; anything else is answered normally.
      if ('send' in next) { question = next.send; thanks = true; }
    }
    busy.current = true;
    setError(''); setContacts([]); setLink(null); setGate(null); setNotified(false);
    voice.setState('thinking');
    const history = turns.slice(-6);
    setTurns(list => [...list, { role: 'user', content: question }]);
    let gated = false;
    try {
      const answer = await askFamily({ data: { message: question, history, customPhoto: !!custom, customName: custom?.name ?? '', lang } });
      setReply(answer.reply);
      if (answer.action.type === 'services_found') setContacts(answer.action.contacts);
      if (answer.action.type === 'share_gate') { setGate({ action: answer.action, lang: answer.lang, thanks }); gated = true; }
      // Personal / vulgar talk with an official photo: say the rule and open the "+" photo box right away.
      if (answer.action.type === 'change_photo' && isAdmin) { setPhotoRule(true); setPhotoOpen(true); }
      setTurns(list => [...list, { role: 'assistant', content: answer.reply }]);
      voice.setState('idle');
      const speaking = voice.speak(answer.reply, answer.lang);
      const { runFamilyAction } = await import('@/lib/family-actions');
      const outcome = await runFamilyAction(answer.action, !!me);
      await speaking;
      if (outcome?.ok) setNotified(true);
      // Guided request whose notification went out (jobs / workers): close with the thank-you line.
      if (thanks && !gated && outcome?.ok) {
        setReply(current => `${current}\n\n${GUIDE_THANKS}`);
        if (outcome.link) setLink(outcome.link);
        await voice.speak(GUIDE_THANKS, 'te');
      } else if (outcome) {
        setReply(current => `${current}\n\n${outcome.say}`);
        if (outcome.link) setLink(outcome.link);
        await voice.speak(outcome.say, 'te');
      }
      const resume = answerFirst && !gated ? signupSteps.current[0] : undefined;
      if (resume) await signupAsk(resume);
    } catch (failure) {
      voice.setState('idle');
      const message = failureText(failure);
      setError(message);
      await voice.speak(message, 'te');
    } finally {
      busy.current = false;
      const next = queued.current;
      queued.current = null;
      if (next) void ask(next);
      // The share card waits for a tap, so the mic stays off until the numbers are unlocked.
      else if (!gated) listenAgain();
    }
  };

  const unlock = async () => {
    if (!gate || unlocking) return;
    const { action, lang: replyLang, thanks } = gate;
    setUnlocking(true);
    voice.stopSpeaking();
    try {
      const { contacts: found } = await unlockFamilyNumbers({ data: { categories: action.categories, towns: action.towns } });
      setContacts(found);
      setGate(null);
      const { runFamilyAction } = await import('@/lib/family-actions');
      const outcome = await runFamilyAction(areaAlert(action, found.length), !!me);
      if (outcome?.ok) setNotified(true);
      const service = action.kind === 'vehicle' ? '' : action.service;
      const said = outcome && !outcome.ok
        ? outcome.say
        // Guided request: numbers on screen and the members notified.
        : thanks && found.length ? GUIDE_THANKS
        : found.length ? line(replyLang, 'unlocked', service)
          : action.kind === 'vehicle' ? outcome?.say ?? '' : line(replyLang, 'askedTown', action.service);
      if (outcome?.link) setLink(outcome.link);
      setReply(said);
      await voice.speak(said, outcome && !outcome.ok ? 'te' : replyLang);
      // Read the numbers out slowly, digit by digit, so they can be noted down.
      const spoken = found.filter(contact => contact.phone).slice(0, 3)
        .map(contact => `${contact.name}: ${contact.phone!.split('').join(' ')}`).join('. ');
      if (spoken) await voice.speak(spoken, replyLang);
      listenAgain();
    } catch (failure) {
      const message = failureText(failure);
      setError(message);
      void voice.speak(message, 'te');
    } finally { setUnlocking(false); }
  };

  const talk = async (again = false) => {
    setError('');
    if (!again) { handsFree.current = true; quietListens.current = 0; }
    try {
      const said = await voice.listen();
      if (said) { quietListens.current = 0; await ask(said); return; }
      // Cancelled because a typed answer is already being handled.
      if (busy.current) return;
      quietListens.current += 1;
      // Two quiet turns in a row: stop listening on its own.
      if (handsFree.current && quietListens.current < 2) { void talk(true); return; }
      handsFree.current = false;
      typeBox.current?.focus();
      if (!signupSteps.current.length) setError('ఏమీ వినిపించలేదు. మైక్ నొక్కి మళ్ళీ చెప్పండి, లేదా కింద టైప్ చేయండి.');
    } catch {
      // The site mic did not open: no warning; the typing box (with the keyboard's own mic) carries on the talk.
      handsFree.current = false;
      setMicBlocked(true);
      typeBox.current?.focus();
    }
  };

  const mobileMode = stepNow === 'mobile' && !pendingMobile;
  useEffect(() => { if (mobileMode) { setTyped(''); typeBox.current?.focus(); } }, [mobileMode]);

  /** "అవును, సరైనది" / "మార్చాలి" under a read-back number: answered like a typed reply. */
  const confirmMobile = (yes: boolean) => {
    if (voice.state === 'listening') voice.cancelListening();
    handsFree.current = voice.canListen && !micBlocked;
    quietListens.current = 0;
    void ask(yes ? 'అవును' : 'కాదు');
  };

  /** Typed in the avatar box: answered by voice at once, like a spoken question. */
  const askTyped = () => {
    const question = typed.trim();
    if (!question || (mobileMode && !/^[6-9]\d{9}$/.test(question))) return;
    setTyped('');
    // A typed answer replaces the open mic, so its recording never comes back as a second answer.
    if (voice.state === 'listening') voice.cancelListening();
    handsFree.current = voice.canListen && !micBlocked;
    quietListens.current = 0;
    void ask(question);
  };

  /** Mic in the box: continues a conversation already going, otherwise starts with the greeting. */
  const micTap = () => {
    // Second tap while recording: stop and send what was said.
    if (voice.state === 'listening') { voice.stopListening(); return; }
    if (needsBellFirst()) { void bellFirst(); return; }
    if (guide.current || signupSteps.current.length || handsFree.current) { void talk(); return; }
    void begin({ id: Date.now(), mode: 'voice', text: '' });
  };

  const begin = async (next: AskStart) => {
    // The mic reopens after every answer (typed and quick-pill questions too) until the member stops or goes quiet.
    handsFree.current = voice.canListen;
    quietListens.current = 0;
    card.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    // Not signed in and the bell not rung yet: ring the bell first; the bell opens the mic for the details.
    if (next.mode === 'voice' && needsBellFirst()) { handsFree.current = false; await bellFirst(); return; }
    // First mic touch by a new member: the avatar asks name, mobile, work and town before anything else.
    const signingUp = next.mode === 'voice' && !signupSteps.current.length && await startSignup();
    if (!signingUp) {
      if (next.mode === 'voice' && voice.canListen) await guideHello();
      else if (next.mode === 'voice') await greet(true);
      else if (!greetedOnce.current) await greet(false);
    }
    if (next.mode === 'text') { await ask(next.text); return; }
    if (!voice.canListen) { setError('ఈ బ్రౌజర్‌లో మైక్ పని చేయదు. కింద టైప్ చేసి అడగండి, నేను మాట్లాడి జవాబిస్తాను.'); return; }
    // Half a second after the avatar's last word, the mic opens by itself.
    await new Promise(resolve => setTimeout(resolve, REOPEN_MIC_MS));
    await talk(true);
  };

  // Each quick button starts here (the mic in the box calls begin directly).
  useEffect(() => {
    if (!start || handled.current === start.id) return;
    handled.current = start.id;
    void begin(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per new start
  }, [start?.id]);

  const forget = async () => {
    try {
      await forgetFamilyMemories();
      toast.success('సరే, మీరు చెప్పిన కుటుంబ విషయాలన్నీ మర్చిపోయాను');
    } catch { toast.error('ఇప్పుడు కుదరలేదు. మళ్ళీ ప్రయత్నించండి'); }
  };

  const stop = () => { handsFree.current = false; voice.stopSpeaking(); voice.cancelListening(); };
  const state = voice.state;
  const active = state === 'speaking' || state === 'listening';
  const shareHref = gate && typeof window !== 'undefined'
    ? `https://wa.me/?text=${encodeURIComponent(shareMessage(gate.lang, window.location.origin))}`
    : 'https://wa.me/';

  // Any touch on the box by someone not signed in (the mic button handles its own tap first).
  return <section ref={card} onClick={() => { if (needsBellFirst()) void bellFirst(); }} aria-label={`${avatarName} — మీ AI కుటుంబ సహాయకులు`} className="flex scroll-mt-4 flex-col gap-3 rounded-2xl border-2 border-gold bg-royal p-4 text-on-royal">
    <div className="flex items-start gap-4">
      <div className="flex shrink-0 flex-col items-center gap-2">
        <div className="avatar-waves" data-state={state}>
          <img src={avatarPhoto} alt={`${avatarName} ఫోటో`} width={88} height={88} className="size-22 rounded-full object-cover" />
        </div>
        {isAdmin && <button type="button" onClick={() => setPhotoOpen(true)}
          className="flex min-h-9 items-center gap-1 rounded-full border border-gold px-2.5 text-xs font-bold text-gold focus-visible:outline-2 focus-visible:outline-gold">
          <Camera className="size-3.5" aria-hidden="true" />ఫోటో మార్చుకోండి
        </button>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="min-w-0 truncate text-lg font-extrabold text-gold">{avatarName}</p>
        {isAdmin && <div role="radiogroup" aria-label="అవతార్ గొంతు (అడ్మిన్)" className="flex gap-1 self-start rounded-full border border-gold p-0.5">
          {VOICES.map(option => <button key={option.value} type="button" role="radio" aria-checked={avatar === option.value}
            onClick={() => { voice.stopSpeaking(); setVoiceChoice(option.value); }}
            className="min-h-8 rounded-full px-2.5 text-xs font-bold text-gold aria-checked:bg-gold aria-checked:text-royal focus-visible:outline-2 focus-visible:outline-gold">
            {option.label}
          </button>)}
        </div>}
        <p className="flex items-center gap-2 text-sm" aria-live="polite">
          <span className="avatar-bars" data-on={active} aria-hidden="true"><span /><span /><span /><span /></span>
          {STATUS[state]}
        </p>
        {state === 'listening' && voice.heard && <p className="text-sm italic">"{voice.heard}"</p>}
      </div>
    </div>

    <div className="flex items-center gap-2">
      <Button type="button" onClick={micTap} disabled={state === 'thinking'} aria-pressed={state === 'listening'}
        className="min-h-12 flex-1 gap-2 whitespace-normal bg-gold text-base font-bold text-royal hover:bg-gold">
        {state === 'listening'
          ? <><span className="size-3 shrink-0 animate-pulse rounded-full bg-destructive" aria-hidden="true" />వింటున్నాను... ఆపడానికి నొక్కండి</>
          : <><Mic className="size-5" aria-hidden="true" />మాట్లాడండి</>}
      </Button>
      {(active || handsFree.current) && <Button type="button" variant="outline" onClick={stop} className="min-h-12 gap-2 border-gold text-gold"><Square className="size-4" aria-hidden="true" />ఆపండి</Button>}
    </div>

    {/* Every answer lands here, right above the typing box, so it is seen without scrolling away. */}
    <div ref={results} className="flex scroll-mt-4 flex-col gap-3" aria-label="జవాబు">
      {reply && <p className="whitespace-pre-line text-pretty rounded-xl bg-on-royal/10 p-3 text-lg leading-relaxed" aria-live="polite">{reply}</p>}

      {gate && <div className="flex flex-col gap-3 rounded-xl border-2 border-gold p-3">
        <p className="text-pretty font-bold leading-relaxed text-gold">{line(gate.lang, 'shareGate')}</p>
        {gate.action.listed > 0 && <p className="flex items-center gap-2 text-sm leading-relaxed">
          <Lock className="size-4 shrink-0" aria-hidden="true" />
          {gate.action.town} లో {Math.min(gate.action.listed, 3)} నంబర్లు సిద్ధంగా ఉన్నాయి. షేర్ చేయగానే కనిపిస్తాయి.
        </p>}
        <Button asChild disabled={unlocking} className="min-h-12 gap-2 bg-gold text-base font-bold text-royal hover:bg-gold">
          <a href={shareHref} target="_blank" rel="noopener noreferrer" onClick={() => void unlock()} aria-busy={unlocking}>
            <Share2 className="size-5" aria-hidden="true" />{unlocking ? 'తెరుస్తున్నాను…' : 'WhatsApp లో షేర్ చేయండి'}
          </a>
        </Button>
      </div>}

      {contacts.length > 0 && <ul className="flex flex-col gap-2" aria-label="దొరికిన నంబర్లు">
        {contacts.slice(0, 3).map(contact => <li key={contact.userId} className="flex flex-col gap-2 rounded-xl border-2 border-gold p-3">
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-lg font-extrabold">{contact.name}</span>
            <span className="truncate text-sm leading-relaxed">{contact.service} · {contact.town}{contact.external ? ' · Google Business' : ''}</span>
          </span>
          {contact.phone
            ? <a href={telHref(contact.phone)} aria-label={`${contact.name} కి కాల్ చేయండి: ${contact.phone}`}
              className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-gold px-4 text-lg font-extrabold text-royal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
              <Phone className="size-5 shrink-0" aria-hidden="true" />
              <span>కాల్ చేయండి</span>
              <span className="font-mono tabular-nums" translate="no">{contact.phone}</span>
            </a>
            : contact.external ? null : <Link to="/profile/$userId" params={{ userId: contact.userId }} className="flex min-h-12 items-center justify-center rounded-full border border-gold px-4 font-bold text-gold">ప్రొఫైల్ చూడండి</Link>}
        </li>)}
      </ul>}

      {notified && <p role="status" className="flex items-center gap-2 rounded-xl bg-success p-3 text-base font-extrabold leading-snug text-success-foreground">
        <CircleCheck className="size-5 shrink-0" aria-hidden="true" />సంబంధిత సభ్యులందరికీ నోటిఫికేషన్ పంపబడింది ✅
      </p>}

      {link && <Button asChild variant="outline" className="min-h-11 self-start border-gold text-gold"><Link to={link.to}>{link.label}</Link></Button>}
      {start?.list && <QuickListLink kind={start.list} town={me?.profile?.location ?? ''} />}

      {error && <p role="alert" className="rounded-lg border border-destructive p-2 text-sm leading-relaxed">{error}</p>}
    </div>
    {pendingMobile && <div className="flex flex-col gap-2" role="group" aria-label="మొబైల్ నంబర్ నిర్ధారణ">
      <p className="text-center font-mono text-2xl font-extrabold tracking-widest text-gold">{pendingMobile.slice(0, 5)} {pendingMobile.slice(5)}</p>
      <div className="flex gap-2">
        <Button type="button" onClick={() => confirmMobile(true)} className="min-h-12 flex-1 bg-gold text-base font-bold text-royal hover:bg-gold">అవును, సరైనది</Button>
        <Button type="button" variant="outline" onClick={() => confirmMobile(false)} className="min-h-12 flex-1 border-gold text-base font-bold text-gold">మార్చాలి</Button>
      </div>
    </div>}
    <p id={`${typeId}-hint`} className="text-pretty text-sm font-bold leading-relaxed text-gold">
      {mobileMode ? 'మీ 10 అంకెల మొబైల్ నంబర్ కింద టైప్ చేయండి (లేదా మాట్లాడండి నొక్కి చెప్పండి)' : '🎙️ మాట్లాడటానికి కింది బాక్స్ నొక్కి కీబోర్డు మైక్ వాడండి — లేదా టైప్ చేసి అడగండి'}
    </p>
    <form className="flex items-center gap-2 rounded-full border border-gold py-1 pl-4 pr-1" onSubmit={event => { event.preventDefault(); askTyped(); }}>
      <label htmlFor={`${typeId}-type`} className="sr-only">ఇక్కడ టైప్ చేసి అడగండి</label>
      <input ref={typeBox} id={`${typeId}-type`} type={mobileMode ? 'tel' : 'text'} inputMode={mobileMode ? 'numeric' : 'text'} enterKeyHint="send"
        autoComplete={mobileMode ? 'tel-national' : 'off'} maxLength={mobileMode ? 18 : 500} value={typed} aria-describedby={`${typeId}-hint`}
        onChange={event => setTyped(mobileMode ? typedMobile(event.target.value) : event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault(); }}
        placeholder={mobileMode ? `10 అంకెల మొబైల్ నంబర్ (${typed.length}/10)` : 'ఇక్కడ టైప్ చేసి అడగండి...'}
        className="min-h-11 min-w-0 flex-1 bg-transparent text-base leading-normal text-on-royal outline-none placeholder:text-on-royal/70" />
      <button type="submit" aria-label="పంపండి · Send" disabled={(mobileMode ? !/^[6-9]\d{9}$/.test(typed) : !typed.trim()) || state === 'thinking'}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-gold text-royal disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
        <SendHorizontal className="size-5" aria-hidden="true" />
      </button>
    </form>
    <p className="text-xs leading-relaxed text-muted-foreground">
      {me ? 'మీరు చెప్పే కుటుంబ విషయాలు (పిల్లల చదువు, పరీక్షలు వంటివి) గుర్తుంచుకుని మళ్ళీ ఆప్యాయంగా అడుగుతాను. ' : ''}
      మీ భాషలోనే మాట్లాడండి, అదే భాషలో జవాబిస్తాను. మైక్ ఒక్కసారి నొక్కితే చాలు, ప్రతి జవాబు తర్వాత మళ్ళీ వింటాను. అందరి భద్రత కోసం చట్టవిరుద్ధమైన విషయాల గురించిన మాటలు నిర్వాహకులకు తెలియజేయబడతాయి.
    </p>
    <AvatarPhotoDialog open={photoOpen} onOpenChange={value => { setPhotoOpen(value); if (!value) setPhotoRule(false); }}
      current={custom} defaultVoice={avatarFor(gender)} rule={photoRule} />
    {me && <button type="button" onClick={() => void forget()} className="min-h-11 self-start text-sm font-bold text-gold underline underline-offset-4">నా విషయాలు మర్చిపో · Forget what I shared</button>}
  </section>;
}
