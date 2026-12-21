import { useDeferredValue, useEffect, useId, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { MessageCircle, Phone, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';

type Match = {
  name: string; phone: string; category: string | null; town: string | null; detail: string | null;
  email: string | null; source: 'directory' | 'member'; user_id: string | null; total: number;
};

const LIMIT = 200;

/**
 * One search box over every saved directory contact and every member: name, mobile (any part, +91/spaces ignored),
 * village/area, category, profession or Gmail. Each typed word must match; results update as you type.
 */
export function AdminContactSearch({ query }: { query?: string } = {}) {
  const id = useId();
  const { data: me } = useMe();
  const embedded = query !== undefined;
  const [typed, setTyped] = useState('');
  const text = embedded ? query : typed;
  const setText = setTyped;
  const [term, setTerm] = useState('');
  const deferred = useDeferredValue(term);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text]);

  const search = useQuery({
    queryKey: ['admin-contact-search', deferred],
    enabled: !!me?.isAdmin && deferred.length >= 2,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_search_contacts', { _q: deferred, _limit: LIMIT });
      if (error) throw error;
      return (data ?? []) as Match[];
    },
  });

  if (!me?.isAdmin) return null;
  const rows = deferred.length >= 2 ? search.data ?? [] : [];
  const total = rows[0]?.total ?? 0;
  const waiting = text.trim() !== deferred || search.isFetching;
  // Inside the admin page's top search, contacts appear only when something matches (section names keep working).
  if (embedded && (text.trim().length < 2 || (!rows.length && !waiting))) return null;

  return <section role={embedded ? undefined : 'search'} aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-xl border bg-card p-3">
    <h2 id={`${id}-title`} className="flex items-center gap-2 text-lg font-bold text-gold"><Search aria-hidden="true" className="size-5" />సభ్యులు & డైరెక్టరీ సెర్చ్ · Members & Directory Search</h2>
    {!embedded && <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-q`}>పేరు, మొబైల్ నంబర్, ఊరు, విభాగం లేదా వృత్తి</Label>
      <div className="relative flex items-center">
        <Input id={`${id}-q`} type="search" inputMode="search" autoComplete="off" value={text} maxLength={80}
          onChange={event => setText(event.target.value)} placeholder="ఉదా: Mancherial lorry owners · 98765 · Plumber"
          aria-describedby={`${id}-count`} className="h-12 pr-11 text-base" />
        {text && <Button type="button" variant="ghost" size="icon" className="absolute right-0.5 size-11" aria-label="సెర్చ్ క్లియర్ చేయండి" onClick={() => setText('')}><X /></Button>}
      </div>
    </div>}
    <p id={`${id}-count`} role="status" aria-live="polite" className="text-sm font-bold">
      {text.trim().length < 2 ? 'కనీసం 2 అక్షరాలు / అంకెలు టైప్ చేయండి'
        : search.isError ? 'సెర్చ్ పనిచేయలేదు; మళ్లీ ప్రయత్నించండి'
        : waiting && !search.data ? 'వెతుకుతున్నాం…'
        : `మొత్తం ${total} నంబర్లు దొరికాయి${total > rows.length ? ` · మొదటి ${rows.length} చూపిస్తున్నాం (ఇంకా పదం కలిపి వెతకండి)` : ''}`}
    </p>
    {rows.length > 0 && <ul className={`flex flex-col gap-2 ${waiting ? 'opacity-60' : ''}`}>
      {rows.map(row => <li key={`${row.source}-${row.user_id ?? ''}-${row.phone}-${row.name}`} className="flex flex-col gap-1.5 rounded-lg border p-2.5">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 break-words font-bold" translate="no">{row.name}</p>
          <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs">{row.source === 'member' ? 'సభ్యుడు' : 'డైరెక్టరీ'}</span>
        </div>
        {row.phone ? <p className="text-base font-bold tabular-nums" translate="no">+91 {row.phone}</p>
          : <p className="text-sm text-muted-foreground">మొబైల్ నంబర్ లేదు</p>}
        <p className="break-words text-sm text-muted-foreground" translate="no">
          {[row.category, row.town, row.detail, row.email].filter(Boolean).join(' · ') || '—'}
        </p>
        {row.phone && <div className="grid grid-cols-2 gap-2">
          <Button asChild variant="outline" size="sm" className="min-h-10"><a href={`tel:+91${row.phone}`}><Phone aria-hidden="true" />ఫోన్<span className="sr-only"> {row.name}</span></a></Button>
          <Button asChild variant="outline" size="sm" className="min-h-10"><a href={`https://wa.me/91${row.phone}`} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />WhatsApp<span className="sr-only"> {row.name} (కొత్త ట్యాబ్‌లో)</span></a></Button>
        </div>}
      </li>)}
    </ul>}
  </section>;
}
