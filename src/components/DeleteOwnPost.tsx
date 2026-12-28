import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { deleteOwnPost } from '@/lib/delete-own-post';
import { useMe } from '@/lib/session';

/**
 * The owner deletes their own ad (delete_own_post checks ownership on the server; an ad that sharing evidence still
 * points at is closed instead). The admin can delete any ad.
 */
export function DeleteOwnPost({ id, owner }: { id: string; owner: string }) {
  const [busy, setBusy] = useState(false); const qc = useQueryClient(); const { data: me } = useMe();
  if (!me) return null;
  const mine = me.id === owner;
  if (!mine && !me.isAdmin) return null;
  return <Button variant="destructive" disabled={busy} data-subscription-exempt className="h-auto min-h-11 whitespace-normal" onClick={async () => {
    if (busy || !window.confirm('నిజంగా డిలీట్ చెయ్యాలా?')) return;
    setBusy(true);
    try {
      if (mine) {
        const r = await supabase.rpc('delete_own_post', { _post: id });
        if (r.error) throw r.error;
        toast.success(r.data === 'closed' ? 'ప్రకటన మూసివేశాం (షేర్ రుజువు ఉన్నందున పూర్తిగా తొలగించలేదు)' : 'ప్రకటన డిలీట్ అయింది');
      } else {
        await deleteOwnPost(id);
        toast.success('ప్రకటన డిలీట్ అయింది');
      }
      await qc.invalidateQueries();
    } catch { toast.error('ప్రకటన డిలీట్ కాలేదు; మళ్లీ ప్రయత్నించండి'); }
    finally { setBusy(false); }
  }}><Trash2 />{mine ? 'నా ప్రకటన డిలీట్ చేయండి' : 'డిలీట్'}</Button>;
}
