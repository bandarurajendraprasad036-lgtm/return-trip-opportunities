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

const OPEN_PATHS = ['/auth', '/auth/callback', '/admin-login', '/reset-password'];
/** Posting an ad cannot be skipped: the database rejects posts without a mobile number. */
const REQUIRED_PATHS = ['/post/new'];

/**
 * Google login never asks for the number; members without a 10-digit +91 number get a reminder 24 hours after
 * joining (push dispatcher). Only the post-ad page asks here, and it cannot be skipped. The database enforces the
 * same rule on posting, voting and the service bell.
 */
export function MobileNumberGate() {
  const { data: me } = useMe();
  const pathname = useRouterState({ select: state => state.location.pathname });
  const qc = useQueryClient();
  const navigate = useNavigate();
  const loginModalAsking = useLoginFlowActive();
  const mustGive = REQUIRED_PATHS.some(path => pathname.startsWith(path));
  const missing = !!me && !me.isAdmin && !hasValidMobile(me.profile?.phone);
  // Logging in never asks for the number (a reminder goes after 24 hours); only posting an ad needs it right away.
  const required = missing && mustGive && !OPEN_PATHS.some(path => pathname.startsWith(path)) && !loginModalAsking;
  // After Gmail login, a one-time optional box; OK (even empty) lets the member straight in.
  const [answered, setAnswered] = useState(() => typeof window !== 'undefined' && !!me?.id && window.localStorage.getItem(`mobile-asked:${me.id}`) === '1');
  const askedKey = me?.id ? `mobile-asked:${me.id}` : '';
  const alreadyAsked = answered || (typeof window !== 'undefined' && !!askedKey && window.localStorage.getItem(askedKey) === '1');
  const optionalOpen = missing && !required && !alreadyAsked && !OPEN_PATHS.some(path => pathname.startsWith(path)) && !loginModalAsking;
  const closeOptional = () => { if (askedKey) window.localStorage.setItem(askedKey, '1'); setAnswered(true); };
  const signOut = async () => {
    await qc.cancelQueries(); qc.clear();
    await supabase.auth.signOut();
    await navigate({ to: '/auth', replace: true });
  };

  if (optionalOpen) return <Dialog open onOpenChange={open => { if (!open) closeOptional(); }}>
    <DialogContent className="top-4 flex max-h-[calc(100dvh-2rem)] translate-y-0 flex-col gap-4 overflow-y-auto sm:top-[50%] sm:translate-y-[-50%]">
      <DialogTitle className="text-xl leading-relaxed text-gold text-balance">మీ WhatsApp మొబైల్ నంబర్ ఇవ్వండి</DialogTitle>
      <DialogDescription className="text-base leading-relaxed text-foreground">
        నంబర్ ఇవ్వకపోయినా OK నొక్కి నేరుగా యాప్‌లోకి వెళ్లవచ్చు. (ప్రకటన పెట్టేటప్పుడు మాత్రం నంబర్ అవసరం.)
      </DialogDescription>
      <AskMobileNumber optional onDone={closeOptional} />
    </DialogContent>
  </Dialog>;

  // Anchored to the top on phones so the on-screen keyboard never covers the number box or its button.
  return <Dialog open={required}>
    <DialogContent className="top-4 flex max-h-[calc(100dvh-2rem)] translate-y-0 flex-col gap-4 overflow-y-auto sm:top-[50%] sm:translate-y-[-50%] [&>button:last-child]:hidden"
      onEscapeKeyDown={event => event.preventDefault()} onPointerDownOutside={event => event.preventDefault()} onInteractOutside={event => event.preventDefault()}>
      <DialogTitle className="text-xl leading-relaxed text-gold text-balance">ముందుగా మీ మొబైల్ నంబర్ ఇవ్వండి</DialogTitle>
      <DialogDescription className="text-base leading-relaxed text-foreground">
        ప్రకటన పెట్టడానికి, ఓటు వేయడానికి, సర్వీస్ గంట కొట్టడానికి మీ 10 అంకెల (+91) మొబైల్ నంబర్ తప్పనిసరి.
      </DialogDescription>
      <AskMobileNumber />
      <Button type="button" variant="ghost" onClick={() => void navigate({ to: '/' })}>హోమ్ పేజీకి వెళ్ళండి · Home</Button>
      <Button type="button" variant="ghost" onClick={() => void signOut()}>లాగౌట్ · Log out</Button>
    </DialogContent>
  </Dialog>;
}
