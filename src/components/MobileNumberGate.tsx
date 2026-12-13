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

/**
 * Every signed-in member (Google or mobile) must save a 10-digit +91 number before using the app, so posting,
 * voting and the service bell always have a contact. The database enforces the same rule on those actions.
 */
export function MobileNumberGate() {
  const { data: me } = useMe();
  const pathname = useRouterState({ select: state => state.location.pathname });
  const qc = useQueryClient();
  const navigate = useNavigate();
  const loginModalAsking = useLoginFlowActive();
  const required = !!me && !me.isAdmin && !hasValidMobile(me.profile?.phone) && !OPEN_PATHS.some(path => pathname.startsWith(path)) && !loginModalAsking;

  const signOut = async () => {
    await qc.cancelQueries(); qc.clear();
    await supabase.auth.signOut();
    await navigate({ to: '/auth', replace: true });
  };

  return <Dialog open={required}>
    <DialogContent className="flex max-h-[90svh] flex-col gap-4 overflow-y-auto [&>button:last-child]:hidden"
      onEscapeKeyDown={event => event.preventDefault()} onPointerDownOutside={event => event.preventDefault()} onInteractOutside={event => event.preventDefault()}>
      <DialogTitle className="text-xl leading-relaxed text-gold text-balance">ముందుగా మీ మొబైల్ నంబర్ ఇవ్వండి</DialogTitle>
      <DialogDescription className="text-base leading-relaxed text-foreground">
        ప్రకటన పెట్టడానికి, ఓటు వేయడానికి, సర్వీస్ గంట కొట్టడానికి మీ 10 అంకెల (+91) మొబైల్ నంబర్ తప్పనిసరి.
      </DialogDescription>
      <AskMobileNumber />
      <Button type="button" variant="ghost" onClick={() => void signOut()}>లాగౌట్ · Log out</Button>
    </DialogContent>
  </Dialog>;
}
