import { useMe } from '@/lib/session';
import { useAccountProgram } from '@/lib/use-account-program';
import { hasValidMobile } from '@/lib/phone';

export const CUSTOMER_CATEGORY = 'Customer';
/** The provider's "లోకల్ వెహికల్" tick, stored as one of their work categories; route details can follow later. */
export const LOCAL_VEHICLE = 'Local Vehicle';

/**
 * The simple 3-step profile is done: "మీరు ఎవరు?" chosen (a provider has at least one work picked), a valid 10-digit
 * mobile, and the details saved with the final bell tap. Name and town are optional. Mirrors the database's
 * profile_ready_for_actions, which still decides every protected action on the server.
 */
export function useProfileComplete() {
  const { data: me, isPending } = useMe();
  const { data: program, isLoading } = useAccountProgram(me?.id);
  const loading = isPending || (!!me && isLoading);
  const complete = !!me && (me.isAdmin || (
    hasValidMobile(me.profile?.phone) && !!program?.member_kind?.trim() && !!program?.category?.trim()
  ));
  return { me, loading, complete };
}
