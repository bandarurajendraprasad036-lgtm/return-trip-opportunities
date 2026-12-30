import { Link } from '@tanstack/react-router';
import { ClipboardList, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useProfileComplete } from '@/lib/use-profile-complete';

export const FILL_DETAILS_TITLE = 'మీ వివరాలు పూర్తిగా నింపండి';

/**
 * Shown instead of a service (full jathakam, plumber, electrician, vehicle booking, biodata) until the member's
 * simple 3-step profile is saved. Touching it opens the "మీ వివరాలు" page; signed-out visitors log in first and come back.
 */
export function ProfileRequiredNotice({ what, onNavigate }: { what?: string | undefined; onNavigate?: (() => void) | undefined }) {
  return <section aria-labelledby="fill-details-title" className="flex flex-col items-center gap-3 rounded-xl border-2 border-gold p-4 text-center">
    <ClipboardList className="size-10 text-gold" aria-hidden="true" />
    <h2 id="fill-details-title" className="text-pretty text-xl font-extrabold leading-snug text-gold">{FILL_DETAILS_TITLE}</h2>
    <p className="text-pretty text-base leading-relaxed text-foreground">
      {what ? `${what} కోసం ` : ''}ముందుగా మీ వివరాలు ఇవ్వండి: మీరు ఎవరు?, మొబైల్ నంబర్, చివరగా గంట కొట్టి Allow. ఒక్క నిమిషం మాత్రమే.
    </p>
    <Button asChild className="h-auto min-h-14 w-full whitespace-normal text-lg font-extrabold">
      <Link to="/my-details" hash="account-profile" onClick={onNavigate}>{FILL_DETAILS_TITLE}</Link>
    </Button>
  </section>;
}

/** Renders the service only once the profile is complete; otherwise the notice above. */
export function ProfileRequired({ what, onNavigate, children }: { what?: string; onNavigate?: () => void; children: React.ReactNode }) {
  const { loading, complete } = useProfileComplete();
  if (loading) return <p role="status" className="flex items-center justify-center gap-2 py-6"><Loader2 className="size-6 animate-spin text-gold" aria-hidden="true" />వస్తోంది…</p>;
  return complete ? <>{children}</> : <ProfileRequiredNotice what={what} onNavigate={onNavigate} />;
}
