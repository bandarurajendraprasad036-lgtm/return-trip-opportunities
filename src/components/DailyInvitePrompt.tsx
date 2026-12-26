import { useEffect, useState } from 'react';
import { useLocation } from '@tanstack/react-router';
import { Contact, MessageCircle, Plus, Share2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useMe } from '@/lib/session';
import { useHomeBellRung } from '@/lib/home-bell';
import { referralLink } from '@/lib/account-program';
import { safeLocal } from '@/lib/safe-storage';

const SHOWN_KEY = 'gayatri-invite-prompt-day';
const MAX_NUMBERS = 10;
const HIDDEN_PATHS = ['/auth', '/auth/callback', '/admin', '/admin-login', '/reset-password', '/my-details'];

type ContactsManager = { select: (props: string[], options: { multiple: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]> };
type Invitee = { phone: string; name: string };

/** Last 10 digits of an Indian mobile, or null; contacts often carry +91, spaces or a leading 0. */
export function indianMobile(value: string): string | null {
  const digits = value.replace(/\D/g, '').slice(-10);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function contactsApi(): ContactsManager | null {
  const nav = navigator as Navigator & { contacts?: ContactsManager };
  return nav.contacts && typeof nav.contacts.select === 'function' ? nav.contacts : null;
}

function inviteMessage(name: string, link: string) {
  const greeting = name ? `నమస్తే ${name} గారు!` : 'నమస్తే!';
  return `${greeting} నేను గాయత్రి వన్ (Gayatri One) వాడుతున్నాను. ప్లంబర్, ఎలక్ట్రీషియన్, మేసన్ పనులు, వాహనాలు, ఉద్యోగాలు అన్నీ ఇక్కడ దొరుకుతాయి. మీరు కూడా గంట కొట్టి జాయిన్ అవ్వండి, మీ పనికి నోటిఫికేషన్ వస్తుంది:\n${link}`;
}

function whatsappUrl(phone: string, text: string) {
  return `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;
}

export function DailyInvitePrompt() {
  const { data: me } = useMe();
  const rung = useHomeBellRung();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [invitees, setInvitees] = useState<Invitee[]>([]);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [canPick, setCanPick] = useState(false);
  const code = me?.profile?.referral_code ?? '';
  const eligible = !!me && !me.isAdmin && !!code && rung && !HIDDEN_PATHS.includes(pathname);

  useEffect(() => {
    setCanPick(!!contactsApi());
  }, []);

  useEffect(() => {
    if (!eligible) return;
    let shownToday = false;
    try { shownToday = safeLocal.getItem(SHOWN_KEY) === today(); } catch { /* Show anyway. */ }
    if (shownToday) return;
    const timer = window.setTimeout(() => {
      setOpen(true);
      try { safeLocal.setItem(SHOWN_KEY, today()); } catch { /* Optional. */ }
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [eligible]);

  if (!me || !code) return null;
  const link = referralLink(code);

  const add = (entries: Invitee[]) => {
    setInvitees(current => {
      const next = [...current];
      for (const entry of entries) {
        if (next.length >= MAX_NUMBERS) break;
        if (entry.phone === me.profile?.phone || next.some(item => item.phone === entry.phone)) continue;
        next.push(entry);
      }
      return next;
    });
  };

  const openChat = (invitee: Invitee) => {
    window.open(whatsappUrl(invitee.phone, inviteMessage(invitee.name, link)), '_blank', 'noopener,noreferrer');
  };

  const pickContacts = async () => {
    const api = contactsApi();
    if (!api) return;
    setError('');
    try {
      const picked = await api.select(['name', 'tel'], { multiple: true });
      const found: Invitee[] = [];
      for (const contact of picked) {
        const phone = (contact.tel ?? []).map(indianMobile).find((value): value is string => !!value);
        if (phone) found.push({ phone, name: contact.name?.[0]?.trim().slice(0, 40) ?? '' });
      }
      if (!found.length) { setError('ఎంచుకున్న కాంటాక్ట్స్‌లో సరైన మొబైల్ నంబర్ లేదు'); return; }
      add(found);
      const first = found[0];
      if (first) openChat(first);
    } catch (pickError) {
      if ((pickError as Error)?.name !== 'AbortError') setError('కాంటాక్ట్స్ తెరవలేకపోయాం; నంబర్ టైప్ చేయండి');
    }
  };

  const addTyped = () => {
    const phone = indianMobile(typed);
    if (!phone) { setError('సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి'); return; }
    setError('');
    setTyped('');
    add([{ phone, name: '' }]);
    openChat({ phone, name: '' });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogTitle className="text-xl text-balance">మీతో పాటు మరికొందరిని జాయిన్ చేయండి</DialogTitle>
        <DialogDescription className="text-base leading-relaxed text-pretty">
          మీకు తెలిసిన ప్లంబర్, ఎలక్ట్రీషియన్, మేసన్, డ్రైవర్లు, వాహన యజమానుల నంబర్లు ఇవ్వండి. ఒక్కొక్కరికి WhatsApp లో ఆహ్వానం నేరుగా వెళ్తుంది. వాళ్ళు చూసి జాయిన్ అయితే మీ రిఫరల్‌లో లెక్కలోకి వస్తారు.
        </DialogDescription>

        <div className="flex flex-col gap-3">
          <Button asChild size="lg" className="h-auto min-h-12 whitespace-normal">
            <a href={`https://wa.me/?text=${encodeURIComponent(inviteMessage('', link))}`} target="_blank" rel="noopener noreferrer">
              <Share2 aria-hidden="true" />WhatsApp లో షేర్ చేయండి<span className="sr-only"> (కొత్త ట్యాబ్‌లో)</span>
            </a>
          </Button>
          {canPick
            ? <Button type="button" size="lg" variant="outline" className="h-auto min-h-12 whitespace-normal" onClick={() => void pickContacts()}>
              <Contact aria-hidden="true" />ఫోన్ కాంటాక్ట్స్ నుండి ఎంచుకోండి
            </Button>
            : <p className="text-sm leading-relaxed text-muted-foreground">ఈ ఫోన్/బ్రౌజర్‌లో కాంటాక్ట్స్ ఎంచుకునే సదుపాయం లేదు — కింద నంబర్ టైప్ చేయండి.</p>}
          <form className="flex gap-2" onSubmit={event => { event.preventDefault(); addTyped(); }}>
            <label htmlFor="invite-phone" className="sr-only">మొబైల్ నంబర్</label>
            <Input id="invite-phone" inputMode="numeric" autoComplete="tel" maxLength={14} value={typed} onChange={event => setTyped(event.target.value)} placeholder="మొబైల్ నంబర్ టైప్ చేయండి" />
            <Button type="submit" variant="outline" aria-label="నంబర్ జోడించండి"><Plus aria-hidden="true" /></Button>
          </form>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          {invitees.length > 0 && (
            <ul className="flex flex-col gap-2" aria-label="ఆహ్వానించాల్సిన నంబర్లు">
              {invitees.map(invitee => (
                <li key={invitee.phone} className="flex items-center gap-2 rounded-lg border p-2">
                  <span className="min-w-0 flex-1 truncate text-base">{invitee.name ? `${invitee.name} · ` : ''}{invitee.phone}</span>
                  <Button type="button" size="sm" onClick={() => openChat(invitee)}>
                    <MessageCircle aria-hidden="true" />WhatsApp
                  </Button>
                  <Button type="button" size="sm" variant="ghost" aria-label={`${invitee.phone} తీసేయండి`} onClick={() => setInvitees(current => current.filter(item => item.phone !== invitee.phone))}>
                    <X aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm leading-relaxed text-muted-foreground">నంబర్లు మీ ఫోన్‌లోనే ఉంటాయి; మేము ఎక్కడా సేవ్ చేయము.</p>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>తర్వాత</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
