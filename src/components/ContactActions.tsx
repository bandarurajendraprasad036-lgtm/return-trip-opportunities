import { isAdminNumber } from '@/lib/phone';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { MessageCircle, MessageSquare, Phone, Video } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { inviteVideoMeeting } from '@/lib/video-meeting.functions';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';

/** Video calling is for the admin and ₹749-plan members; decided by the viewer, never hidden per person. */
export function useCanVideoCall() {
  const { data: me } = useMe();
  const tier = useQuery({
    queryKey: ['my-plan-tier', me?.id],
    enabled: Boolean(me && !me.isAdmin),
    staleTime: 60_000,
    queryFn: async () => { const { data, error } = await supabase.rpc('my_plan_tier'); if (error) throw error; return data; },
  });
  return Boolean(me && (me.isAdmin || tier.data === 'p749'));
}

function Action({ label, icon, href, external, disabled, primary, onClick }: {
  label: string; icon: ReactNode; href?: string; external?: boolean; disabled?: boolean; primary?: boolean; onClick?: () => void;
}) {
  const className = 'h-auto min-h-14 flex-1 basis-0 flex-col gap-0.5 px-1 py-1.5 text-xs font-bold [&_svg]:size-5';
  if (href && !disabled) return <Button asChild variant={primary ? 'default' : 'outline'} className={className}>
    <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{icon}<span>{label}</span></a>
  </Button>;
  return <Button type="button" variant={primary ? 'default' : 'outline'} className={className} disabled={disabled} onClick={onClick}>{icon}<span>{label}</span></Button>;
}

/**
 * Chat · Video Call · WhatsApp · Call side by side in one row for a member card.
 * Missing number or account disables that button instead of hiding it, so the row keeps its shape.
 */
export function ContactActions({ peer, phone, name, onChat, busy, resolvePeer }: {
  peer?: string | null | undefined; phone?: string | null | undefined; name: string; onChat?: (() => void) | undefined; busy?: boolean | undefined;
  /** Anonymous lists: finds the member only when Video Call is pressed. */
  resolvePeer?: (() => Promise<string | null>) | undefined;
}) {
  const nav = useNavigate();
  const { data: me } = useMe();
  const canVideo = useCanVideoCall();
  const digits = (phone ?? '').replace(/\D/g, '').slice(-10);
  const dial = /^[6-9]\d{9}$/.test(digits) && !isAdminNumber(digits);
  const other = peer && peer !== me?.id ? peer : null;

  const chat = () => {
    if (onChat) { onChat(); return; }
    if (!me) { toast.error('చాట్ కోసం లాగిన్ అవ్వండి'); return; }
    if (other) void nav({ to: '/chat/$userId', params: { userId: other }, search: { post: undefined } });
  };
  /**
   * A real video meeting: the room opens here at once and the other member gets the same link as a notification
   * (phone push included), so the call works even when their app is closed or the network blocks direct calls.
   */
  const video = async () => {
    // Opened inside the tap so the browser allows it; pointed at the room once the invite is sent.
    const pending = window.open('', '_blank');
    // A lookup that returns nothing has already told the member why (payment, error).
    const target = other ?? (resolvePeer ? await resolvePeer().catch(() => null) : null);
    if (!target || target === me?.id) { pending?.close(); return; }
    try {
      const { url } = await inviteVideoMeeting({ data: { peer: target } });
      if (pending && !pending.closed) pending.location.href = url; else window.location.assign(url);
      toast.success(`${name} గారికి వీడియో కాల్ లింక్ పంపాం. వారు చేరగానే మాట్లాడవచ్చు`);
    } catch (error) {
      pending?.close();
      toast.error(error instanceof Error ? error.message : 'వీడియో కాల్ తెరవలేకపోయాం');
    }
  };

  return <div role="group" aria-label={`${name}: సంప్రదించే ఆప్షన్లు`} className="flex w-full gap-1">
    <Action label="Chat" primary icon={<MessageCircle aria-hidden="true" />} disabled={busy || (!onChat && !other)} onClick={chat} />
    {canVideo && <Action label="Video Call" icon={<Video aria-hidden="true" />} disabled={busy || (!other && !resolvePeer)} onClick={() => void video()} />}
    <Action label="WhatsApp" icon={<MessageSquare aria-hidden="true" />} disabled={!dial} href={`https://wa.me/91${digits}`} external />
    <Action label="Call" icon={<Phone aria-hidden="true" />} disabled={!dial} href={`tel:+91${digits}`} />
  </div>;
}
