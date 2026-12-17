import { useState } from 'react';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { AskMobileNumber } from '@/components/AskMobileNumber';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { hasValidMobile } from '@/lib/phone';
import { useMe } from '@/lib/session';
import { useLoginFlowActive } from '@/lib/login-flow';
import { safeSession } from '@/lib/safe-storage';

const OPEN_PATHS = ['/auth', '/auth/callback', '/admin-login', '/reset-password'];
/** Posting an ad cannot be skipped: the database rejects posts without a mobile number. */
const REQUIRED_PATHS = ['/post/new'];
const LATER_KEY = 'gayatri-mobile-later';

/**
 * Signed-in members without a 10-digit +91 number are asked for it once per visit and can choose "Later"
 * to browse (e.g. straight after Google login). On the post-ad page it cannot be skipped. The database
 * enforces the same rule on posting, voting and the service bell.
 */
export function MobileNumberGate() {
  const { data: me } = useMe();
  const pathname = useRouterState({ select: state => state.location.pathname });
  const qc = useQueryClient();
  const navigate = useNavigate();
  const loginModalAsking = useLoginFlowActive();
  const [later, setLater] = useState(() => safeSession.getItem(LATER_KEY) === '1');
  const mustGive = REQUIRED_PATHS.some(path => pathname.startsWith(path));
  const missing = !!me && !me.isAdmin && !hasValidMobile(me.profile?.phone);
  const required = missing && !OPEN_PATHS.some(path => pathname.startsWith(path)) && !loginModalAsking && (mustGive || !later);

  const askLater = () => { safeSession.setItem(LATER_KEY, '1'); setLater(true); };
  const signOut = async () => {
    await qc.cancelQueries(); qc.clear();
    await supabase.auth.signOut();
    await navigate({ to: '/auth', replace: true });
  };

  // Anchored to the top on phones so the on-screen keyboard never covers the number box or its button.
  return <Dialog open={required}>
    <DialogContent className="top-4 flex max-h-[calc(100dvh-2rem)] translate-y-0 flex-col gap-4 overflow-y-auto sm:top-[50%] sm:translate-y-[-50%] [&>button:last-child]:hidden"
      onEscapeKeyDown={event => event.preventDefault()} onPointerDownOutside={event => event.preventDefault()} onInteractOutside={event => event.preventDefault()}>
      <DialogTitle className="text-xl leading-relaxed text-gold text-balance">ముందుగా మీ మొబైల్ నంబర్ ఇవ్వండి</DialogTitle>
      <DialogDescription className="text-base leading-relaxed text-foreground">
        ప్రకటన పెట్టడానికి, ఓటు వేయడానికి, సర్వీస్ గంట కొట్టడానికి మీ 10 అంకెల (+91) మొబైల్ నంబర్ తప్పనిసరి.
      </DialogDescription>
      <AskMobileNumber />
      {mustGive
        ? <Button type="button" variant="ghost" onClick={() => void navigate({ to: '/' })}>హోమ్ పేజీకి వెళ్ళండి · Home</Button>
        : <Button type="button" variant="outline" className="min-h-12 text-base" onClick={askLater}>తర్వాత ఇస్తాను · Later</Button>}
      <Button type="button" variant="ghost" onClick={() => void signOut()}>లాగౌట్ · Log out</Button>
    </DialogContent>
  </Dialog>;
}
