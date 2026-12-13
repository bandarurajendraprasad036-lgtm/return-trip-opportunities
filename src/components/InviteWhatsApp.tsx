import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { INVITE_PROFESSIONS, inviteErrorMessage, inviteMessage, inviteMessageWithoutCode, whatsappUrl } from '@/lib/invites';

/** Invite a new person over WhatsApp with a personal join link for their profession (no SMS is used). */
export function InviteWhatsApp({ title = 'వాట్సాప్ ద్వారా ఆహ్వానించండి · Invite via WhatsApp' }: { title?: string }) {
  const { data: me } = useMe();
  const [phone, setPhone] = useState('');
  const [profession, setProfession] = useState<string>(INVITE_PROFESSIONS[0]);
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  if (!me) return null;
  const chosen = profession === 'other' ? other.trim() : profession;

  const send = async () => {
    if (!/^[6-9]\d{9}$/.test(phone)) { toast.error(inviteErrorMessage('VALID_MOBILE_REQUIRED')); return; }
    if (chosen.length < 2) { toast.error(inviteErrorMessage('PROFESSION_REQUIRED')); return; }
    // Open the tab during the tap so phones do not block it as a pop-up, then point it at WhatsApp.
    // (A 'noopener' window returns no handle, which left a blank tab and moved the app itself to WhatsApp.)
    const win = window.open('about:blank', '_blank');
    if (win) win.opener = null;
    setBusy(true);
    let code: string | null = null;
    try {
      const { data, error } = await supabase.rpc('create_invite', { _phone: phone, _profession: chosen });
      if (error || !data) throw error ?? new Error('NO_CODE');
      code = data;
    } catch (error) {
      const reason = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : 'unknown';
      // Only system problems and the daily limit ring the admin bell; existing members do not.
      if (!/ALREADY_MEMBER/.test(reason)) void supabase.rpc('report_client_alert', { _kind: 'whatsapp', _code: reason.slice(0, 200) });
    }
    // WhatsApp always opens: with the one-tap join link when it was made, otherwise with the site link.
    const url = whatsappUrl(phone, code ? inviteMessage(chosen, code) : inviteMessageWithoutCode(chosen));
    if (win) win.location.href = url;
    else if (!window.open(url, '_blank')) window.location.href = url;
    toast.success('వాట్సాప్ తెరిచాం. అక్కడ Send నొక్కండి.');
    setPhone(''); setOther('');
    setBusy(false);
  };

  return <form className="flex flex-col gap-3 rounded-lg border border-gold p-3" onSubmit={event => { event.preventDefault(); void send(); }}>
    <p className="font-bold text-gold">{title}</p>
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="invite-phone">కొత్తవారి మొబైల్ నంబర్</Label>
      <Input id="invite-phone" type="tel" inputMode="numeric" value={phone} maxLength={10} placeholder="9XXXXXXXXX"
        onChange={event => setPhone(event.target.value.replace(/\D/g, '').slice(0, 10))} className="h-12 text-lg" />
    </div>
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="invite-profession">వారి వృత్తి · Profession</Label>
      <select id="invite-profession" value={profession} onChange={event => setProfession(event.target.value)} className="h-12 rounded-md border border-input bg-background px-3 text-base text-foreground">
        {INVITE_PROFESSIONS.map(p => <option key={p} value={p}>{p}</option>)}
        <option value="other">ఇతర వృత్తి · Other</option>
      </select>
      {profession === 'other' && <Input aria-label="వృత్తి పేరు" value={other} maxLength={40} placeholder="ఉదా: Tailor" onChange={event => setOther(event.target.value)} />}
    </div>
    <Button type="submit" disabled={busy} className="h-12 gap-2 text-base"><MessageCircle aria-hidden="true" />{busy ? 'వేచి ఉండండి…' : 'వాట్సాప్‌లో పంపండి'}</Button>
    <p className="text-xs leading-relaxed">వారు లింక్ నొక్కి జాయిన్ అయితే మీ రిఫరల్‌గా లెక్కిస్తాం. ఈ ఆహ్వానానికి SMS కోడ్ వాడము.</p>
  </form>;
}
