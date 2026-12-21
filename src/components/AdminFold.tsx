import { createContext, useContext, useId, useState, type ReactNode } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { AdminContactSearch } from '@/components/AdminContactSearch';

const AdminSearch = createContext('');

export function adminFoldMatches(query: string, title: string, keywords = '') {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const haystack = `${title} ${keywords}`.toLowerCase();
  return words.every(word => haystack.includes(word));
}

/** Search box over all admin sections: typing opens the matching small headings and hides the rest. */
export function AdminFoldSearch({ children }: { children: ReactNode }) {
  const id = useId();
  const [query, setQuery] = useState('');
  return <AdminSearch.Provider value={query}>
    <div className="sticky top-0 z-10 flex items-center gap-2 rounded-lg border bg-background px-2">
      <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <label htmlFor={id} className="sr-only">అడ్మిన్ విభాగాలు వెతకండి</label>
      <Input id={id} type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="వెతకండి · Search (విభాగం, పేరు, నంబర్, ఊరు, Lorry…)" className="h-10 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0" />
    </div>
    <AdminContactSearch query={query} />
    <div className="flex flex-col gap-2">{children}</div>
  </AdminSearch.Provider>;
}

/** One admin section as a small heading; the content mounts only when opened (by tap or by search). */
export function AdminFold({ title, keywords, children }: { title: string; keywords?: string; children: ReactNode }) {
  const id = useId();
  const query = useContext(AdminSearch);
  const [open, setOpen] = useState(false);
  const searching = query.trim().length > 0;
  const matches = adminFoldMatches(query, title, keywords);
  if (searching && !matches) return null;
  const shown = open || searching;
  return <section aria-labelledby={`${id}-h`} className="rounded-lg border bg-card text-card-foreground">
    <h2 id={`${id}-h`} className="text-sm font-bold">
      <button type="button" aria-expanded={shown} aria-controls={`${id}-c`} onClick={() => setOpen(!shown)}
        className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left">
        <span className="text-pretty">{title}</span>
        <ChevronDown aria-hidden="true" className={`size-4 shrink-0 transition-transform ${shown ? 'rotate-180' : ''}`} />
      </button>
    </h2>
    {shown && <div id={`${id}-c`} className="border-t p-2">{children}</div>}
  </section>;
}
