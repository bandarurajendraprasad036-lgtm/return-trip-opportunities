import { useEffect, useState } from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { supabase } from '@/integrations/supabase/client';
import { takeAuthReturn } from '@/lib/auth-navigation';
import { safeSession } from '@/lib/safe-storage';
import { FALLBACK_PHONE_KEY, reportLoginProblem } from '@/lib/login-issues';

export const Route = createFileRoute('/auth_/callback')({
  head: () => ({ meta: [
    { title: 'ప్రవేశిస్తున్నాం — గాయత్రి వన్ · Gayatri One' },
    { name: 'description', content: 'గూగుల్ ప్రవేశం పూర్తవుతోంది.' },
    { property: 'og:title', content: 'ప్రవేశిస్తున్నాం — గాయత్రి వన్' },
    { property: 'og:description', content: 'గూగుల్ ప్రవేశం పూర్తవుతోంది.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: Callback,
});

function Callback() {
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let done = false;
    const stored = safeSession.getItem('gayatri-auth-destination');
    const to = stored === '/admin-login' ? '/admin-login' : '/';

    const go = async () => {
      if (done) return;
      done = true;
      safeSession.removeItem('gayatri-auth-destination');
      // Google login lands straight on the home page (admins on the admin login); the mobile number popup
      // there can be postponed with "Later".
      takeAuthReturn(to);
      void navigate({ href: to, replace: true });
    };

    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session) void go();
    });

    /** Tier 3: Google did not finish, so go straight to the SMS code login (the bell already knows why). */
    const toSms = (reason: string) => {
      if (done) return;
      done = true;
      reportLoginProblem('google', `callback:${reason}`, { phone: safeSession.getItem(FALLBACK_PHONE_KEY) });
      void navigate({ to: '/auth', search: { fallback: 'sms' }, replace: true });
    };

    const handleAuth = async () => {
      const params = new URLSearchParams(window.location.search);
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const denied = params.get('error_code') ?? params.get('error') ?? hash.get('error_code') ?? hash.get('error');
      if (denied) { toSms(denied); return; }
      const code = params.get('code');
      if (code) {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (!error && data.session) {
          void go();
          return;
        }
      }
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        void go();
      }
    };

    void handleAuth();

    const timer = setTimeout(() => {
      if (done) return;
      setFailed(true);
      toSms('no-session');
    }, 12000);

    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(timer);
    };
  }, [navigate]);

  return (
    <main className="mx-auto max-w-md space-y-4 p-6 text-center text-lg">
      {failed ? (
        <>
          <p role="alert">ప్రవేశం పూర్తి కాలేదు. మళ్లీ ప్రయత్నించండి.</p>
          <Link to="/auth" className="text-primary underline">ప్రవేశ పేజీ</Link>
        </>
      ) : (
        <p role="status">ప్రవేశిస్తున్నాం…</p>
      )}
    </main>
  );
}
