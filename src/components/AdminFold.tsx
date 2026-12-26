import { Children, createContext, isValidElement, useContext, useId, useState, type ReactElement, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Search } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AdminContactSearch } from '@/components/AdminContactSearch';
import { useJsonSetting, useSaveJsonSetting } from '@/lib/app-setting';

const AdminSearch = createContext('');

export function adminFoldMatches(query: string, title: string, keywords = '') {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const haystack = `${title} ${keywords}`.toLowerCase();
  return words.every(word => haystack.includes(word));
}

const ORDER_KEY = 'admin_section_order';
const orderSchema = z.array(z.string().max(300)).max(200);

/** Sections in the admin's saved order; sections not in the saved list keep their place from the code. */
export function orderTitles(titles: string[], saved: string[]) {
  const rank = new Map(saved.map((title, index) => [title, index]));
  const placed = titles.filter(title => rank.has(title)).sort((a, b) => rank.get(a)! - rank.get(b)!);
  const result: string[] = [];
  let next = 0;
  for (const title of titles) result.push(rank.has(title) ? placed[next++]! : title);
  return result;
}

/** Moves one section a step up (-1) or down (+1); returns the full new order to save. */
export function moveTitle(order: string[], title: string, step: -1 | 1) {
  const from = order.indexOf(title);
  const to = from + step;
  if (from < 0 || to < 0 || to >= order.length) return order;
  const next = [...order];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

/** Search box over all admin sections, with Move Up / Move Down beside each one (order saved in the database). */
export function AdminFoldSearch({ children }: { children: ReactNode }) {
  const id = useId();
  const [query, setQuery] = useState('');
  const { data: saved = [] } = useJsonSetting(ORDER_KEY, orderSchema, []);
  const save = useSaveJsonSetting(ORDER_KEY, orderSchema);
  const [busy, setBusy] = useState(false);
  const sections = Children.toArray(children).filter(isValidElement) as ReactElement<{ title?: unknown }>[];
  const byTitle = new Map(sections.map(section => [String(section.props.title ?? section.key), section]));
  const order = orderTitles([...byTitle.keys()], saved);
  const searching = query.trim().length > 0;
  const move = async (title: string, step: -1 | 1) => {
    setBusy(true);
    try { await save(moveTitle(order, title, step)); } catch { toast.error('ఆర్డర్ సేవ్ కాలేదు; మళ్ళీ ప్రయత్నించండి'); }
    finally { setBusy(false); }
  };
  return <AdminSearch.Provider value={query}>
    <div className="sticky top-0 z-10 flex items-center gap-2 rounded-lg border bg-background px-2">
      <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <label htmlFor={id} className="sr-only">అడ్మిన్ విభాగాలు వెతకండి</label>
      <Input id={id} type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="వెతకండి · Search (విభాగం, పేరు, నంబర్, ఊరు, Lorry…)" className="h-10 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0" />
    </div>
    <AdminContactSearch query={query} />
    <ol className="flex flex-col gap-2">
      {order.map((title, index) => {
        const section = byTitle.get(title)!;
        if (searching) return <li key={title} className="empty:hidden">{section}</li>;
        return <li key={title} className="flex items-start gap-1">
          <div className="min-w-0 flex-1">{section}</div>
          <div className="flex shrink-0 flex-col gap-1">
            <Button type="button" size="icon" variant="outline" className="size-11" disabled={busy || index === 0}
              aria-label={`${title}: పైకి జరపండి (Move Up)`} title="పైకి (Move Up)" onClick={() => void move(title, -1)}><ArrowUp aria-hidden="true" /></Button>
            <Button type="button" size="icon" variant="outline" className="size-11" disabled={busy || index === order.length - 1}
              aria-label={`${title}: కిందికి జరపండి (Move Down)`} title="కిందికి (Move Down)" onClick={() => void move(title, 1)}><ArrowDown aria-hidden="true" /></Button>
          </div>
        </li>;
      })}
    </ol>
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
