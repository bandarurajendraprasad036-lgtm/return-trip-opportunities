import { useState } from 'react';
import { ChevronDown, Trash2 } from 'lucide-react';
import { AdminCategoryManager } from '@/components/AdminCategoryManager';
import { AdminBellBoardSection } from '@/components/AdminBellBoardSection';
import { BELL_BOARD_LABELS, BELL_BOARD_SECTIONS } from '@/lib/bell-board';

/**
 * The only place delete buttons appear: categories and bell rows of every list (work wanted / offered, service
 * providers, vehicle bells). Member pages are add-only, even when the admin browses them.
 */
export function AdminListDeletes() {
  const [open, setOpen] = useState(false);
  return <section className="rounded-xl border bg-card">
    <h2 className="m-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)} className="flex min-h-12 w-full items-center gap-2 p-3 text-left text-base font-bold">
        <Trash2 className="size-5 shrink-0 text-destructive" aria-hidden="true" />
        <span className="flex-1">కేటగిరీలు & గంట జాబితాలు తొలగించండి (అడ్మిన్ మాత్రమే)</span>
        <ChevronDown className={`size-5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
    </h2>
    {open && <div className="flex flex-col gap-4 border-t p-3">
      <AdminCategoryManager />
      {BELL_BOARD_SECTIONS.map(section => <div key={section} className="flex flex-col gap-2">
        <h3 className="text-sm font-bold">{BELL_BOARD_LABELS[section]}</h3>
        <AdminBellBoardSection section={section} />
      </div>)}
    </div>}
  </section>;
}
