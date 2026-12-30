import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { HOROSCOPE_WHATSAPP_NUMBER } from '@/lib/horoscope-offer';

// Loaded on first use, so the home page does not carry the login code until someone taps.
const loginFunctions = () => import('@/lib/whatsapp-member-login.functions');

const STORAGE_KEY = 'gayatri-member-login';
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const POLL_MS = 2500;
const WAIT_MS = 10 * 60_000;

type Pending = { code: string; secret: string; startedAt: number };

function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `Member_${[...bytes].map(byte => CODE_LETTERS[byte % CODE_LETTERS.length]).join('')}`;
}
function randomSecret() {
  return [...crypto.getRandomValues(new Uint8Array(32))].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function readPending(): Pending | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as Pending | null;
    return saved && Date.now() - saved.startedAt < WAIT_MS ? saved : null;
  } catch { return null; }
}
const whatsappLink = (code: string) => `https://wa.me/${HOROSCOPE_WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hi GayatriOne ${code}`)}`;

/**
 * "మాతో చాట్ చేయండి" under the home temple bell, the site's one chat button, for everyone.
 * Signed out ("login"): opens WhatsApp with "Hi GayatriOne Member_XXXXXX" typed; after Send, this page signs in to that
 * WhatsApp number's account by itself. The code is made here with a secret that never leaves this browser, so only this
 * page can use the confirmation. Signed in, or with the 1-tap login switched off ("chat"): just the WhatsApp chat.
 */
export function WhatsAppMemberLogin({ mode = 'login' }: { mode?: 'login' | 'chat' }) {
  if (mode === 'chat') return <div className="flex flex-col items-center gap-2 px-3"><ChatLink href={CHAT_LINK} /></div>;
  return <MemberLogin />;
}

const CHAT_LINK = `https://wa.me/${HOROSCOPE_WHATSAPP_NUMBER}?text=${encodeURIComponent('Hi')}`;

function ChatLink({ href, onClick }: { href: string; onClick?: () => void }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick}
    className="inline-flex min-h-14 max-w-full flex-wrap items-center justify-center gap-x-2 rounded-full bg-whatsapp px-5 py-2 text-center text-lg font-extrabold leading-snug text-whatsapp-foreground shadow-md outline-none transition-transform focus-visible:ring-4 focus-visible:ring-whatsapp/40 active:scale-95">
    <span aria-hidden="true">📲</span><span className="text-balance">మీకు గాయత్రి వన్ గురించి ఏ డౌట్ ఉన్నా వాట్సాప్ లో చాట్ చేయండి</span>
    <span className="text-sm font-bold">(WhatsApp లో &apos;Hi&apos; పంపండి)</span>
  </a>;
}

function MemberLogin() {
  const qc = useQueryClient();
  const [next, setNext] = useState<Pending>(() => ({ code: randomCode(), secret: randomSecret(), startedAt: 0 }));
  const [waiting, setWaiting] = useState<Pending | null>(null);
  const finishing = useRef(false);

  useEffect(() => { setWaiting(readPending()); }, []);

  useEffect(() => {
    if (!waiting) return;
    let stopped = false;
    const check = async () => {
      if (stopped || finishing.current || document.visibilityState !== 'visible') return;
      if (Date.now() - waiting.startedAt > WAIT_MS) { stop(); toast.info('సమయం అయిపోయింది. మళ్ళీ WhatsApp బటన్ నొక్కండి'); return; }
      try {
        const { pollWhatsAppMemberLogin } = await loginFunctions();
        const result = await pollWhatsAppMemberLogin({ data: { code: waiting.code, secret: waiting.secret } });
        if (result.status === 'pending') return;
        if (result.status !== 'ok') { stop(); return; }
        finishing.current = true;
        const { error } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: result.tokenHash });
        stop();
        if (error) { toast.error('లాగిన్ పూర్తి కాలేదు. మళ్ళీ WhatsApp బటన్ నొక్కండి'); return; }
        toast.success('స్వాగతం! మీరు గాయత్రి వన్ మెంబర్ అయ్యారు 🙏');
        await qc.invalidateQueries();
      } catch (error) {
        if (error instanceof Error && error.message === 'WHATSAPP_LOGIN_DISABLED') { stop(); toast.info('WhatsApp లాగిన్ ప్రస్తుతం ఆఫ్‌లో ఉంది'); }
      } finally { finishing.current = false; }
    };
    const stop = () => { stopped = true; sessionStorage.removeItem(STORAGE_KEY); setWaiting(null); };
    void check();
    const timer = window.setInterval(() => void check(), POLL_MS);
    const back = () => void check();
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => { stopped = true; window.clearInterval(timer); document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); };
  }, [waiting, qc]);

  // The link must open during the tap itself (browsers block it after an await), so the code is registered alongside.
  const onTap = () => {
    const pending = { ...next, startedAt: Date.now() };
    setNext({ code: randomCode(), secret: randomSecret(), startedAt: 0 });
    // Checking starts only once the server knows the code; before that it would answer "expired".
    void loginFunctions().then(({ startWhatsAppMemberLogin }) => startWhatsAppMemberLogin({ data: { code: pending.code, secret: pending.secret } })).then(() => {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pending));
      setWaiting(pending);
    }).catch((error: unknown) => {
      sessionStorage.removeItem(STORAGE_KEY);
      setWaiting(null);
      toast.error(error instanceof Error && error.message === 'WHATSAPP_LOGIN_DISABLED' ? 'WhatsApp లాగిన్ ప్రస్తుతం ఆఫ్‌లో ఉంది' : 'ఇప్పుడు కాలేదు. మళ్ళీ నొక్కండి');
    });
  };

  return <div className="flex flex-col items-center gap-2 px-3">
    <ChatLink href={whatsappLink(next.code)} onClick={onTap} />
    {waiting
      ? <p role="status" className="flex items-center gap-2 text-pretty text-center text-sm font-bold leading-relaxed text-on-royal">
          <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />WhatsApp లో Send నొక్కండి — మీ అకౌంట్ ఇక్కడ ఆటోమేటిక్‌గా లాగిన్ అవుతుంది…
        </p>
      : <p className="max-w-sm text-pretty text-center text-sm font-bold leading-relaxed text-on-royal">
          ఇక్కడ WhatsApp సింబల్ పై టచ్ చేసి &apos;Hi&apos; అని పంపిన తర్వాతనే మీరు గాయత్రి వన్ మెంబర్ (సభ్యులు) అవుతారు — ఆటోమేటిక్‌గా మీ అకౌంట్ యాక్టివేట్ అవుతుంది!
        </p>}
  </div>;
}
