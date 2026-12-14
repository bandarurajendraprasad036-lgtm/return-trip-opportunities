import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useMe } from '@/lib/session';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useManageableAdditions } from '@/lib/manage-additions';
import { useHydrated } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { adminDeleteDiscoveryCategory } from '@/lib/admin-discovery-category.functions';

function exactError(error: unknown) {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error) return String(error.message);
  return String(error);
}

export function AdminBellRowAction({ id, source, section, own = false }: { id: string; source: string; section: string; own?: boolean }) {
  const hydrated = useHydrated();
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data: manageable = [] } = useManageableAdditions();
  const deleteCategory = useServerFn(adminDeleteDiscoveryCategory);

  // Categories are add-only for members; only the admin can delete one.
  const canRemove = source === 'category'
    ? Boolean(me?.isAdmin)
    : Boolean(me?.isAdmin || own || manageable.some(row => row.id === id && row.source === source && row.section === section));

  if (!hydrated || !canRemove) return null;

  async function remove() {
    if (busy) return;
    setBusy(true);
    try {
      if (source === 'category') {
        await deleteCategory({ data: { id, section } });
      } else {
        const result = await supabase.rpc('remove_my_addition', { _id: id, _source: source, _section: section });
        if (result.error) throw result.error;
        if (result.data !== true) throw new Error('NOT_REMOVED');
      }
      setOpen(false);
      await qc.invalidateQueries();
      toast.success(source === 'category' ? 'కేటగిరీ తొలగించారు.' : 'గంట నమోదు తొలగించారు.');
    } catch (error) {
      toast.error(exactError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        data-subscription-exempt
        variant="destructive"
        size="icon"
        className="size-7 shrink-0"
        aria-label={source === 'category' ? 'కేటగిరీ తొలగించండి' : 'గంట నమోదు తొలగించండి'}
        onClick={event => { event.stopPropagation(); setOpen(true); }}
      >
        <Trash2 className="size-3.5" />
      </Button>
      <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
        <DialogContent data-subscription-exempt aria-describedby={undefined} onClick={event => event.stopPropagation()}>
          <DialogTitle className="text-sm font-bold">
            {source === 'category' ? 'ఈ కేటగిరీ తొలగించాలా?' : 'ఈ గంట నమోదు తొలగించాలా?'}
          </DialogTitle>
          <p className="text-xs text-muted-foreground">
            ఇది అందరి జాబితాల నుంచి పోతుంది. ఖాతా, వ్యక్తిగత సంభాషణ తొలగించబడవు.
          </p>
          <Button variant="destructive" size="sm" disabled={busy} onClick={() => void remove()}>
            {busy ? 'తొలగిస్తున్నాం…' : 'అవును, తొలగించండి'}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
