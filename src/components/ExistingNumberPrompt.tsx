import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate } from '@tanstack/react-router';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { EXISTING_NUMBER_MESSAGE, existingNumberNeedsProfile, missingProfileLabels, type ExistingNumberStatus } from '@/lib/existing-number';

const PROFILE_PATH = '/my-details';
const SKIP_PATHS = ['/auth', '/auth/callback', '/admin', '/admin-login', '/reset-password'];
const redirectedKey = (userId: string) => `gayatri-existing-number-redirect:${userId}`;

function alreadyRedirected(userId: string) {
  try { return sessionStorage.getItem(redirectedKey(userId)) === '1'; } catch { return false; }
}
function markRedirected(userId: string) {
  try { sessionStorage.setItem(redirectedKey(userId), '1'); } catch { /* private mode: redirect again next time */ }
}

/**
 * A number the admin uploaded belongs to the person who later logs in with it: the login attaches to that record
 * (no second account), and an incomplete profile is sent once per session to the profile screen with this message.
 */
export function ExistingNumberPrompt() {
  const { data: me } = useMe();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(false);
  const status = useQuery({
    queryKey: ['existing-number-status', me?.id],
    enabled: !!me?.id && !me?.isAdmin,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_existing_number_status');
      if (error) throw error;
      return data as unknown as ExistingNumberStatus;
    },
  });
  const needsProfile = existingNumberNeedsProfile(status.data);

  useEffect(() => {
    if (!me?.id || !needsProfile || pathname === PROFILE_PATH || SKIP_PATHS.some(p => pathname.startsWith(p))) return;
    if (alreadyRedirected(me.id)) return;
    markRedirected(me.id);
    void navigate({ to: PROFILE_PATH });
  }, [me?.id, needsProfile, pathname, navigate]);

  if (!needsProfile || dismissed || pathname !== PROFILE_PATH || !status.data) return null;
  const missing = missingProfileLabels(status.data.missing);
  return <div role="alert" className="fixed inset-x-0 top-0 z-50 flex items-start gap-2 border-b-2 border-gold bg-card p-3 text-card-foreground shadow-lg">
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <p className="text-base font-bold leading-relaxed text-pretty">{EXISTING_NUMBER_MESSAGE}</p>
      {missing.length > 0 && <p className="text-sm leading-relaxed text-muted-foreground">నింపాల్సినవి: {missing.join(', ')}</p>}
    </div>
    <Button type="button" size="icon" variant="ghost" className="shrink-0" aria-label="మూసివేయండి" onClick={() => setDismissed(true)}><X aria-hidden="true" /></Button>
  </div>;
}
