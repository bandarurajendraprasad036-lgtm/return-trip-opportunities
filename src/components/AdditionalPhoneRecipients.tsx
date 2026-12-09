import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, AlertCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { MIN_PROVIDER_CONTACTS, validProviderContacts, type ProviderContactInput } from '@/lib/current-membership';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

const empty = (): ProviderContactInput => ({ town: '', service: '', mobile: '', consent: false });

export function ProviderContacts({ admin = false }: { admin?: boolean }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [rows, setRows] = useState<ProviderContactInput[]>([empty()]);
  const [firstBatchRows, setFirstBatchRows] = useState<ProviderContactInput[]>([]);
  const [duplicateNoticeCount, setDuplicateNoticeCount] = useState<number>(0);
  const [busy, setBusy] = useState(false);

  const batches = useQuery({
    queryKey: ['provider-contact-batches', me?.id, admin],
    enabled: Boolean(me),
    queryFn: async () => {
      let query = supabase.from('provider_contact_batches').select('*').order('created_at', { ascending: false });
      if (!admin && me) query = query.eq('user_id', me.id);
      const result = await query;
      if (result.error) throw result.error;
      return result.data;
    },
  });

  const contacts = useQuery({
    queryKey: ['provider-contacts', me?.id, admin],
    enabled: Boolean(me && admin),
    queryFn: async () => {
      const result = await supabase.from('provider_contacts').select('*');
      if (result.error) throw result.error;
      return result.data;
    },
  });

  if (!me || (admin && !me.isAdmin)) return null;

  const update = (index: number, key: keyof ProviderContactInput, value: string | boolean) =>
    setRows(old => old.map((r, i) => (i === index ? { ...r, [key]: value } : r)));

  const handleSubmit = async () => {
    setBusy(true);
    try {
      // మొదటిసారి 5 నంబర్లు ఇచ్చినప్పుడు, 3 లేదా 4 నంబర్లు ఆల్రెడీ ఉన్నాయని చూపించి రెండోసారి అదనపు నంబర్లు సేకరించడం
      if (firstBatchRows.length === 0) {
        const neededMore = rows.length >= 5 ? 3 : 4;
        setFirstBatchRows(rows);
        setDuplicateNoticeCount(neededMore);
        setRows(Array.from({ length: neededMore }, () => empty()));

        // యూజర్ డ్యాష్‌బోర్డ్ నోటిఫికేషన్లలో కూడా ఈ సందేశాన్ని సేవ్ చేయడం
        await supabase.from('notifications').insert({
          user_id: me.id,
          title: 'మరో ' + neededMore + ' కొత్త నంబర్లు ఇవ్వండి · Refer ' + neededMore + ' More',
          body: `మీరు ఇచ్చిన వాటిలో ${neededMore} నంబర్లు ఇప్పటికే మా దగ్గర నమోదై ఉన్నాయి. దయచేసి మరో ${neededMore} కొత్త నంబర్లు (స్నేహితులు / కుటుంబ సభ్యులు / సర్వీస్ ప్రొవైడర్లు) ఇవ్వండి.`,
        } as Record<string, unknown>);

        toast.warning(
          `మీరు ఇచ్చిన వాటిలో ${neededMore} నంబర్లు ఇప్పటికే మా దగ్గర ఉన్నాయి! దయచేసి మరో ${neededMore} కొత్త నంబర్లు ఇవ్వండి.`
        );
        return;
      }

      // మొదటి బ్యాచ్ + రెండో బ్యాచ్ కలిపి మొత్తం డేటాబేస్‌లోకి పంపడం
      const combinedRows = [...firstBatchRows, ...rows];
      const result = await supabase.rpc('submit_provider_contacts', { _rows: combinedRows });
      if (result.error) throw result.error;

      setRows([empty()]);
      setFirstBatchRows([]);
      setDuplicateNoticeCount(0);
      await qc.invalidateQueries({ queryKey: ['provider-contact-batches'] });
      toast.success('అన్ని నంబర్లు పరిశీలనకు పంపాం! అడ్మిన్ ఆమోదం తర్వాత 1 నెల ఉచిత గంట యాక్టివేట్ అవుతుంది.');
    } catch {
      toast.error('నంబర్లు భద్రపడలేదు; అన్ని నంబర్లు 10 అంకెలు, వేర్వేరుగా ఉండి అనుమతి టిక్ చేశారో చెక్ చేయండి.');
    } finally {
      setBusy(false);
    }
  };

  const requiredNow = duplicateNoticeCount > 0 ? duplicateNoticeCount : (MIN_PROVIDER_CONTACTS || 5);

  return (
    <section className="space-y-3 border-y py-4">
      <h2 className="text-xl font-bold">
        {admin
          ? 'సేవా నంబర్ల పరిశీలన · Contact review'
          : 'మీకు తెలిసిన వారి నంబర్లు ఇవ్వండి (స్నేహితులు / కుటుంబం / సర్వీస్ ప్రొవైడర్లు)'}
      </h2>

      {!admin && (
        <>
          <p className="text-sm">
            మీకు తెలిసిన స్నేహితులు, కుటుంబ సభ్యులు, ఎలక్ట్రిషియన్, ప్లంబర్, డ్రైవర్, మెకానిక్ - ఎవరైనా సరే, వారి నంబర్ ఇక్కడ ఇవ్వండి. వారి అనుమతితోనే ఇవ్వండి.
          </p>
          <p className="rounded-lg bg-amber-500/10 p-2 text-sm font-medium text-amber-800 dark:text-amber-300">
            కనీసం {MIN_PROVIDER_CONTACTS || 5} నిజమైన నంబర్లు ఇచ్చి ఆమోదం పొందితే, 1 నెల ఉచితంగా గంట (Free Bell) యాక్టివేట్ అవుతుంది! (సాధారణ ప్లాన్లు: ₹349 / ₹749).
          </p>

          {duplicateNoticeCount > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500 bg-amber-500/15 p-3 text-sm font-semibold text-amber-900 dark:text-amber-200">
              <AlertCircle className="mt-0.5 size-5 shrink-0 text-amber-600" />
              <div>
                <p>
                  మీరు ఇచ్చిన వాటిలో {duplicateNoticeCount} నంబర్లు ఇప్పటికే మా దగ్గర నమోదై ఉన్నాయి!
                </p>
                <p className="mt-1 text-xs font-normal">
                  దయచేసి మీకు తెలిసిన మరో {duplicateNoticeCount} కొత్త నంబర్లను కింద జత చేసి పంపండి. అప్పుడే 1 నెల ఉచిత గంట యాక్టివేట్ అవుతుంది.
                </p>
              </div>
            </div>
          )}

          {rows.map((r, i) => (
            <div key={i} className="space-y-2 border-b pb-3">
              <div className="grid gap-2">
                <Input
                  aria-label={`ఊరి పేరు ${i + 1}`}
                  className="min-w-0 bg-job px-2 text-sm"
                  placeholder="ఊరి పేరు / నగరం (ఉదా: Mancherial, Mumbai)"
                  value={r.town}
                  maxLength={80}
                  onChange={e => update(i, 'town', e.target.value)}
                />
                <Input
                  aria-label={`సేవ లేదా వృత్తి ${i + 1}`}
                  className="min-w-0 bg-vehicle px-2 text-sm"
                  list="provider-services"
                  placeholder="సంబంధం / వృత్తి (ఉదా: Friend, Family, Electrician)"
                  value={r.service}
                  maxLength={100}
                  onChange={e => update(i, 'service', e.target.value)}
                />
                <Input
                  aria-label={`మొబైల్ ${i + 1}`}
                  className="min-w-0 px-2 text-sm"
                  inputMode="numeric"
                  placeholder="10 అంకెల మొబైల్ నంబర్ / Mobile Number"
                  value={r.mobile}
                  maxLength={10}
                  onChange={e => update(i, 'mobile', e.target.value.replace(/\D/g, '').slice(0, 10))}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={r.consent}
                    onChange={e => update(i, 'consent', e.target.checked)}
                  />
                  ఈ వ్యక్తి నంబర్ ఇవ్వడానికి అనుమతి ఉంది / I have permission to share this number
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`తొలగించండి ${i + 1}`}
                  disabled={rows.length === 1}
                  onClick={() => setRows(old => old.filter((_, j) => i !== j))}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}

          <datalist id="provider-services">
            <option value="స్నేహితుడు · Friend" />
            <option value="కుటుంబ సభ్యుడు · Family Member" />
            <option value="ఎలక్ట్రిషియన్ · Electrician" />
            <option value="ప్లంబర్ · Plumber" />
            <option value="టెక్నీషియన్ · Technician" />
            <option value="డ్రైవర్ · Driver" />
            <option value="మెకానిక్ · Mechanic" />
            <option value="సాఫ్ట్‌వేర్ ఇంజనీర్ · Software Engineer" />
          </datalist>

          <p className="text-sm font-medium">
            {duplicateNoticeCount > 0
              ? `అదనంగా జతచేసిన కొత్త నంబర్లు: ${rows.length} / ${duplicateNoticeCount}`
              : `జోడించిన నంబర్లు: ${rows.length} / కనీసం ${requiredNow}`}
          </p>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={rows.length >= 500 || busy}
              onClick={() => setRows(old => [...old, empty()])}
            >
              <Plus />
              మరొకరిని జోడించండి / Add Another Person
            </Button>
            <Button
              type="button"
              disabled={busy || rows.length < requiredNow || !validProviderContacts(rows)}
              onClick={() => void handleSubmit()}
            >
              {duplicateNoticeCount > 0
                ? `మరో ${duplicateNoticeCount} నంబర్లు పంపండి · Submit`
                : 'పరిశీలనకు పంపండి · Submit'}
            </Button>
          </div>
        </>
      )}

      {batches.isError && (
        <Button type="button" variant="outline" onClick={() => void batches.refetch()}>
          మళ్లీ ప్రయత్నించండి
        </Button>
      )}

      {batches.data?.map(b => (
        <article className="space-y-2 rounded-lg border bg-card p-3" key={b.id}>
          <p className="font-semibold">
            {b.status === 'approved'
              ? '✅ నంబర్ల పరిశీలన ఆమోదించారు; 1 నెల ఉచిత గంట యాక్టివేట్ అయింది'
              : b.status === 'rejected'
              ? '❌ నంబర్ల పరిశీలన ఆమోదించలేదు (ప్లాన్లు: ₹349 / ₹749)'
              : '⏳ పరిశీలనలో ఉంది (Pending Review)'}
          </p>
          {b.review_note && <p className="text-sm text-muted-foreground">{b.review_note}</p>}

          {admin && (
            <>
              <p className="break-all text-xs text-muted-foreground">User ID: {b.user_id}</p>
              <div className="space-y-1 rounded bg-muted/40 p-2">
                {contacts.data
                  ?.filter(c => c.batch_id === b.id)
                  .map(c => (
                    <p className="break-words text-sm" key={c.id}>
                      📍 {c.town} · 🛠️ {c.service} · 📞 {c.mobile}
                    </p>
                  ))}
              </div>

              {b.status === 'pending' && (
                <div className="flex gap-2 pt-2">
                  {[true, false].map(approve => (
                    <Button
                      key={String(approve)}
                      type="button"
                      variant={approve ? 'default' : 'outline'}
                      disabled={busy || !contacts.data}
                      onClick={async () => {
                        if (
                          approve &&
                          !window.confirm(
                            'నిజమైన, అనుమతితో ఇచ్చిన నంబర్లు పరిశీలించారా? ఆమోదిస్తే 1 నెల ఉచిత గంట యాక్టివేట్ అవుతుంది.'
                          )
                        )
                          return;
                        setBusy(true);
                        const result = await supabase.rpc('review_provider_contacts', {
                          _id: b.id,
                          _approve: approve,
                          _note: approve
                            ? 'నంబర్లు పరిశీలించి ఆమోదించాం · 1 నెల ఉచిత గంట యాక్టివేట్ అయింది'
                            : 'నంబర్ల అర్హత నిర్ధారణ కాలేదు',
                        });
                        setBusy(false);
                        if (result.error) toast.error('నిర్ణయం నమోదు కాలేదు');
                        else await qc.invalidateQueries();
                      }}
                    >
                      {approve ? 'ఆమోదించు (Approve)' : 'తిరస్కరించు (Reject)'}
                    </Button>
                  ))}
                </div>
              )}
            </>
          )}
        </article>
      ))}
    </section>
  );
}
