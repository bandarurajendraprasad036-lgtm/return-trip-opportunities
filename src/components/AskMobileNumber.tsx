import { useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { isFakeMobile, reportLoginProblem } from '@/lib/login-issues';
import { hasValidMobile, rememberMobile } from '@/lib/phone';
import { isProfanityError, PROFANITY_MESSAGE } from '@/lib/profanity';
import { useMe } from '@/lib/session';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { typedMobile } from '@/lib/horoscope-offer';

type Gender = 'male' | 'female' | 'other';
const GENDERS: { value: Gender; label: string }[] = [
  { value: 'male', label: 'పురుషుడు · Male' },
  { value: 'female', label: 'స్త్రీ · Female' },
  { value: 'other', label: 'ఇతర · Other' },
];

/** The exact reason a save was refused, in the member's words. */
function saveErrorMessage(error: unknown) {
  const text = error && typeof error === 'object' && 'message' in error ? String((error as { message: unknown }).message) : String(error);
  if (isProfanityError(error)) return PROFANITY_MESSAGE;
  if (text.includes('MOBILE_ALREADY_REGISTERED')) return 'ఈ నంబర్ ఇంకో ఖాతాలో ఉంది. వేరే నంబర్ ఇవ్వండి';
  if (text.includes('PHONE_CHANGE_ALREADY_USED')) return 'మీ నంబర్‌ను ఇప్పటికే ఒకసారి మార్చారు. మార్చాలంటే నిర్వాహకుడిని సంప్రదించండి';
  if (text.includes('MOBILE_LOCKED_DURING_REVIEW')) return 'మీ స్క్రీన్‌షాట్ పరిశీలనలో ఉన్నప్పుడు నంబర్ మార్చలేరు';
  if (text.includes('VALID_MOBILE_REQUIRED')) return 'సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి';
  if (text.includes('ACCOUNT_BLOCKED')) return 'ఈ ఖాతాను నిర్వాహకుడు నిలిపివేశారు';
  return 'వివరాలు భద్రపరచబడలేదు. మళ్ళీ ప్రయత్నించండి — నిర్వాహకుడికి తెలియజేశాం';
}

const reasonCode = (error: unknown) => {
  const text = error && typeof error === 'object' && 'message' in error ? String((error as { message: unknown }).message) : String(error);
  return (text.match(/[A-Z][A-Z_]{4,}/)?.[0] ?? text).slice(0, 60);
};

/**
 * Shown after Google / SMS login when the profile has no mobile number yet: mobile, name and gender are saved
 * straight to the profile — no WhatsApp code needed (the database still keeps one number per account).
 */
export function AskMobileNumber({ optional = false, onDone }: { optional?: boolean; onDone?: () => void } = {}) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState(() => me?.profile?.full_name?.trim() ?? '');
  const [gender, setGender] = useState<Gender | ''>(() => (me?.profile as { gender?: Gender | null } | null | undefined)?.gender ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!me || hasValidMobile(me.profile?.phone)) return null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (optional) {
      // After Gmail login: empty, duplicate or new number — always OK, never an error.
      setBusy(true);
      try {
        const { data } = await supabase.auth.getUser();
        const usable = hasValidMobile(phone) && !isFakeMobile(phone);
        const details = { ...(name.trim().length >= 2 ? { full_name: name.trim().slice(0, 80) } : {}), ...(gender ? { gender } : {}) };
        const changes = usable ? { ...details, phone } : details;
        if (data.user && Object.keys(changes).length) {
          const saved = await supabase.from('profiles').update(changes).eq('id', data.user.id);
          if (saved.error && usable && Object.keys(details).length) await supabase.from('profiles').update(details).eq('id', data.user.id);
          if (usable && !saved.error) rememberMobile(phone);
        }
        await qc.invalidateQueries();
      } catch { /* never block entry */ } finally { setBusy(false); onDone?.(); }
      return;
    }
    if (!hasValidMobile(phone)) { setMsg('సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి'); return; }
    if (isFakeMobile(phone)) { setMsg('ఈ నంబర్ నిజమైన మొబైల్ నంబర్‌లా లేదు. మీ సొంత నంబర్ ఇవ్వండి'); return; }
    if (name.trim().length < 2) { setMsg('మీ పేరు రాయండి'); return; }
    setBusy(true); setMsg('');
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('NO_SESSION');
      const saved = await supabase.from('profiles')
        .update({ phone, full_name: name.trim().slice(0, 80), ...(gender ? { gender } : {}) })
        .eq('id', data.user.id).select('phone').single();
      if (saved.error) throw saved.error;
      if (saved.data.phone !== phone) throw new Error('PHONE_NOT_SAVED');
      rememberMobile(phone);
      await qc.invalidateQueries();
      setMsg('వివరాలు సేవ్ అయ్యాయి');
    } catch (error) {
      setMsg(saveErrorMessage(error));
      // Member choices (number taken, bad words) are not system problems; everything else rings the admin's bell.
      const code = reasonCode(error);
      if (!/^(MOBILE_ALREADY_REGISTERED|BAD_CONTENT|PHONE_CHANGE_ALREADY_USED)$/.test(code)) {
        reportLoginProblem(code === 'NO_SESSION' ? 'session' : 'profile_save', code, { phone, email: me.profile?.email ?? null });
      }
    } finally { setBusy(false); }
  };

  return <form onSubmit={save} className="flex flex-col gap-3 rounded-lg border-2 border-primary p-3">
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-mobile`} className="text-lg font-bold">{optional ? 'మీ WhatsApp మొబైల్ నంబర్ ఇవ్వండి (ఐచ్ఛికం)' : 'మీ మొబైల్ నంబర్ ఇవ్వండి'}</Label>
      <Input id={`${id}-mobile`} type="tel" inputMode="tel" autoComplete="tel-national" maxLength={18} value={phone}
        onChange={e => { setPhone(typedMobile(e.target.value)); setMsg(''); }}
        onFocus={e => { const form = e.currentTarget.form; setTimeout(() => form?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 300); }}
        placeholder="10 అంకెల నంబర్" className="h-12 text-lg" />
    </div>
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-name`} className="text-base">మీ పేరు · Name</Label>
      <Input id={`${id}-name`} autoComplete="name" maxLength={80} value={name} onChange={e => { setName(e.target.value); setMsg(''); }} className="h-12 text-lg" />
    </div>
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-base">లింగం · Gender</legend>
      <div className="flex flex-wrap gap-2">
        {GENDERS.map(option => <button key={option.value} type="button" aria-pressed={gender === option.value} onClick={() => { setGender(option.value); setMsg(''); }}
          className={`min-h-11 rounded-full border-2 px-4 text-base font-bold ${gender === option.value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-card-foreground'}`}>{option.label}</button>)}
      </div>
    </fieldset>
    <Button type="submit" className="min-h-12 w-full text-lg" disabled={busy}>{busy ? 'వేచి ఉండండి…' : optional ? 'OK' : 'సేవ్ చేయండి'}</Button>
    {msg && <p role="status" className="text-base leading-relaxed">{msg}</p>}
  </form>;
}
