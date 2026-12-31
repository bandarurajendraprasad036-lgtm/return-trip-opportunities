import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { RASHI_LABELS } from '@/lib/rashi-search';
import { RASHI_SHARE_COUNTER_KEY, RASHI_SHARE_COUNT_QUERY } from '@/lib/rashi-shares';

// rashi_shares is newer than the generated types; only admins can read it (database rule).
const db = supabase as unknown as SupabaseClient;
const LIST_LIMIT = 5000;

type Share = { id: number; rashi: number; user_id: string | null; created_at: string };
type Person = { id: string; full_name: string | null; phone: string | null };

const time = (iso: string) => new Date(iso).toLocaleString('te-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Users' live counter ON / OFF (ON unless switched OFF). */
function CounterSwitch() {
  const id = useId();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const setting = useQuery({
    queryKey: ['admin-rashi-share-counter'],
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', RASHI_SHARE_COUNTER_KEY).maybeSingle();
      if (error) throw error;
      return data?.value?.trim().toLowerCase() !== 'off';
    },
  });
  const save = async (on: boolean) => {
    if (setting.data === on) return;
    setBusy(true);
    const { error } = await supabase.from('app_settings').upsert({ key: RASHI_SHARE_COUNTER_KEY, value: on ? 'on' : 'off', updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
    qc.setQueryData(['admin-rashi-share-counter'], on);
    void qc.invalidateQueries({ queryKey: RASHI_SHARE_COUNT_QUERY });
    toast.success(on ? 'కౌంటర్ ON: యూజర్లకు షేర్ల సంఖ్య కనిపిస్తుంది' : 'కౌంటర్ OFF: యూజర్లకు కనిపించదు');
  };
  const on = setting.data;
  return <div className="flex items-center justify-between gap-3 rounded-lg border-2 border-gold p-3">
    <div className="flex min-w-0 flex-col gap-0.5">
      <span id={`${id}-label`} className="font-bold">యూజర్లకు లైవ్ కౌంటర్ · {on === undefined ? '…' : on ? 'ON' : 'OFF'}</span>
      <span className="text-sm leading-relaxed text-muted-foreground">హోమ్ స్క్రీన్ & రాశి ఫలాల పాప్-అప్‌లో మొత్తం షేర్ల సంఖ్య మాత్రమే (పేర్లు/నంబర్లు కాదు).</span>
    </div>
    <div role="group" aria-labelledby={`${id}-label`} className="grid shrink-0 grid-cols-2 gap-1">
      <Button type="button" size="sm" variant={on ? 'default' : 'outline'} aria-pressed={on === true} disabled={busy || on === undefined} className="h-10 min-w-16" onClick={() => void save(true)}>ON</Button>
      <Button type="button" size="sm" variant={on === false ? 'destructive' : 'outline'} aria-pressed={on === false} disabled={busy || on === undefined} className="h-10 min-w-16" onClick={() => void save(false)}>OFF</Button>
    </div>
  </div>;
}

/** Admin: 2027 rashi phalalu share report — live total, count per rashi, and who shared (names & numbers, admin only). */
export function AdminRashiShares() {
  const report = useQuery({
    queryKey: ['admin-rashi-shares'],
    refetchInterval: 15_000,
    queryFn: async () => {
      const [total, rows] = await Promise.all([
        db.from('rashi_shares').select('id', { count: 'exact', head: true }),
        db.from('rashi_shares').select('id,rashi,user_id,created_at').order('created_at', { ascending: false }).limit(LIST_LIMIT),
      ]);
      if (total.error) throw total.error;
      if (rows.error) throw rows.error;
      const shares = rows.data as Share[];
      const perRashi = RASHI_LABELS.map((name, rashi) => ({ name, count: shares.filter(share => share.rashi === rashi).length }))
        .sort((a, b) => b.count - a.count);
      const ids = [...new Set(shares.map(share => share.user_id).filter((id): id is string => !!id))];
      const people = new Map<string, Person>();
      for (let start = 0; start < ids.length; start += 200) {
        const batch = await supabase.from('profiles').select('id,full_name,phone').in('id', ids.slice(start, start + 200));
        if (batch.error) throw batch.error;
        for (const person of batch.data as Person[]) people.set(person.id, person);
      }
      return { total: total.count ?? shares.length, shares, perRashi, people, partial: (total.count ?? 0) > shares.length };
    },
  });

  const data = report.data;
  return <div className="flex flex-col gap-4">
    <CounterSwitch />
    {report.isPending && <p role="status">రిపోర్ట్ వస్తోంది…</p>}
    {report.isError && <p role="alert">రిపోర్ట్ రాలేదు. మళ్ళీ ప్రయత్నించండి.</p>}
    {data && <>
      <div className="flex flex-col items-center gap-1 rounded-xl border-2 border-gold bg-card p-4 text-center">
        <span className="text-sm font-bold text-muted-foreground">మొత్తం షేర్లు · Total Rashi Shares</span>
        <span className="text-5xl font-extrabold tabular-nums text-gold" aria-live="polite">{data.total.toLocaleString('en-IN')}</span>
      </div>
      <section aria-label="రాశి వారీగా షేర్లు" className="flex flex-col gap-2">
        <h3 className="font-bold">రాశి వారీగా షేర్లు</h3>
        <ul className="grid grid-cols-2 gap-2">
          {data.perRashi.map(item => <li key={item.name} className="flex items-center justify-between gap-2 rounded-lg border p-2 text-sm">
            <span className="font-bold" translate="no">{item.name}</span>
            <span className="tabular-nums font-extrabold text-gold">{item.count}</span>
          </li>)}
        </ul>
      </section>
      <section aria-label="షేర్ చేసిన వారు" className="flex flex-col gap-2">
        <h3 className="font-bold">షేర్ చేసిన వారు (అడ్మిన్‌కు మాత్రమే)</h3>
        {data.partial && <p className="text-xs text-muted-foreground">తాజా {LIST_LIMIT.toLocaleString('en-IN')} షేర్లు మాత్రమే చూపిస్తున్నాం.</p>}
        {!data.shares.length && <p className="text-sm text-muted-foreground">ఇంకా ఎవరూ షేర్ చేయలేదు.</p>}
        <ul className="flex max-h-[60svh] flex-col gap-1.5 overflow-y-auto overscroll-contain">
          {data.shares.map(share => {
            const person = share.user_id ? data.people.get(share.user_id) : undefined;
            return <li key={share.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-lg border p-2 text-sm">
              <span className="min-w-0 font-bold" translate="no">
                {share.user_id ? person?.full_name?.trim() || 'సభ్యులు (పేరు లేదు)' : 'అతిథి (లాగిన్ కాలేదు)'}
                {person?.phone && <> · <a href={`tel:${person.phone}`} className="underline underline-offset-2">{person.phone}</a></>}
              </span>
              <span className="text-muted-foreground"><span translate="no">{RASHI_LABELS[share.rashi]}</span> · {time(share.created_at)}</span>
            </li>;
          })}
        </ul>
      </section>
    </>}
  </div>;
}
