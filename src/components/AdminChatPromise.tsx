import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Headset } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { useMe } from '@/lib/session';
import { ADMIN_CHAT_PROMISE } from '@/lib/wrong-question';
import { rememberAdminAsk } from '@/lib/admin-ask';

/** Always shown under the requested-numbers box, whether or not numbers were found. */
export function AdminChatPromise({ label = '' }: { label?: string }) {
  const { data: me } = useMe();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const open = async () => {
    if (busy) return;
    if (!me) { await navigate({ to: '/auth' }); return; }
    rememberAdminAsk(label);
    setBusy(true);
    try {
      const admin = await supabase.rpc('support_admin_id');
      if (!admin.error && admin.data && admin.data !== me.id) await navigate({ to: '/chat/$userId', params: { userId: admin.data }, search: { post: undefined } });
      else await navigate({ to: '/dashboard', search: { view: 'chats' } });
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside aria-label="నిర్వాహకుడితో మాట్లాడండి" className="flex flex-col gap-3 rounded-xl border-2 border-primary bg-card p-3 text-card-foreground">
      <p className="text-pretty font-bold leading-relaxed">{ADMIN_CHAT_PROMISE}</p>
      <Button type="button" className="min-h-12 gap-2 whitespace-normal text-base" aria-busy={busy} disabled={busy} onClick={() => void open()}>
        <Headset aria-hidden="true" className="size-5 shrink-0" />నిర్వాహకుడితో మాట్లాడండి
      </Button>
    </aside>
  );
}
