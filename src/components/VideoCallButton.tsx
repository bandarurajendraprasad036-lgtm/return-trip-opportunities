import { useQuery } from '@tanstack/react-query';
import { Video } from 'lucide-react';
import { startCall } from '@/components/CallManager';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';

/** In-app video call to a bell ringer; shown only to the admin and ₹749-plan members the database allows. */
export function VideoCallButton({ peer, name }: { peer: string | null | undefined; name: string }) {
  const { data: me } = useMe();
  const { data: allowed } = useQuery({
    queryKey: ['call-allowed', me?.id, peer],
    enabled: Boolean(me?.id && peer && peer !== me.id),
    staleTime: 30_000,
    queryFn: async () => {
      const r = await supabase.rpc('can_call_member', { _other: peer! });
      if (r.error) throw r.error;
      return r.data === true;
    },
  });
  if (!peer || !allowed) return null;
  return <Button type="button" size="icon" variant="outline" className="size-11 shrink-0 [&_svg]:size-6"
    aria-label={`${name} కు వీడియో కాల్`} title="వీడియో కాల్" onClick={() => startCall(peer, true)}>
    <Video aria-hidden="true" />
  </Button>;
}
