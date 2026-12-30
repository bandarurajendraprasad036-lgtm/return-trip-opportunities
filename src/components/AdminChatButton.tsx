import { useLocation, useNavigate } from "@tanstack/react-router";
import { Headset } from "lucide-react";
import { useState } from "react";
import { AssistantDialog } from '@/components/AssistantDialog';
import { Button } from '@/components/ui/button';
import { useMe } from '@/lib/session';

/**
 * "నిర్వాహకుడితో మాట్లాడండి" on the dashboard, profile and admin pages: opens the AI auto-bot (no admin number,
 * no audio/video call). Money or urgent messages there are passed on to the Admin dashboard.
 */
export function AdminChatButton({ compact = false, labeled = false, homeEntry = false }: { compact?: boolean; labeled?: boolean; homeEntry?: boolean }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { data: me } = useMe();
  const cls = homeEntry
    ? "min-h-11 gap-1.5 bg-royal px-2 text-xs"
    : labeled
    ? "support-action flex min-h-11 items-center gap-1.5 rounded-full border-2 px-3 text-xs font-bold"
    : compact ? 'gold-ring' : "support-action flex w-full items-center gap-3 rounded-xl border-2 p-4 font-bold";
  const body = (<><Headset className="size-5 shrink-0" />{homeEntry ? 'Chat with Admin' : labeled || !compact ? 'నిర్వాహకుడితో మాట్లాడండి' : null}</>);
  if (homeEntry ? location.pathname !== '/' : !me || !['/dashboard', '/admin'].includes(location.pathname)) return null;
  return <>
    <Button data-subscription-exempt type="button" variant="outline" className={`${cls} h-auto whitespace-normal`} aria-label="నిర్వాహకుడితో మాట్లాడండి" title="నిర్వాహకుడితో మాట్లాడండి"
      onClick={() => { if (!me) { void navigate({ to: '/auth' }); return; } setOpen(true); }}>{body}</Button>
    <AssistantDialog open={open} onOpenChange={setOpen} />
  </>;
}
