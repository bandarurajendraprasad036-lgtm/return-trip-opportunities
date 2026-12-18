import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileUp, Plus, Trash2 } from 'lucide-react';
import { contactsFromFile } from '@/lib/invites';
import { useBulkContactsEnabled } from '@/lib/use-public-settings';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { MIN_PROVIDER_CONTACTS, validProviderContacts, type ProviderContactInput } from '@/lib/current-membership';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { sendProviderContactsWhatsApp } from '@/lib/whatsapp-notify';
import { dedupeByMobile, duplicateSummary, savedInBatch } from '@/lib/phone-dedupe';
import { saveCategoryContacts } from '@/lib/whatsapp-settings';

const empty = (): ProviderContactInput => ({ town: '', service: '', mobile: '', consent: false });

export function ProviderContacts({ admin = false }: { admin?: boolean }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [rows, setRows] = useState<ProviderContactInput[]>([empty()]);
  const [busy, setBusy] = useState(false);
  const fileImportOn = useBulkContactsEnabled();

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

  /** Numbers from a phone's exported contacts (.vcf / .csv) fill the list, each with the first row's town and work. */
  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5_000_000) { toast.error('ఫైల్ చాలా పెద్దది (5 MB లోపు ఉండాలి)'); return; }
    const found = contactsFromFile(file.name, await file.text());
    if (!found.length) { toast.error('ఈ ఫైల్‌లో సరైన 10 అంకెల మొబైల్ నంబర్లు లేవు'); return; }
    let added = 0;
    setRows(old => {
      const first = old[0] ?? empty();
      const known = new Set(old.map(r => r.mobile).filter(Boolean));
      const fresh = found.filter(c => !known.has(c.phone) && known.add(c.phone))
        .map(c => ({ town: first.town, service: first.service, mobile: c.phone, consent: false }));
      const kept = old.filter(r => r.mobile || r.town.trim() || r.service.trim());
      const next = [...kept, ...fresh].slice(0, 500);
      added = next.length - kept.length;
      return next.length ? next : [empty()];
    });
    toast.success(`ఫైల్ నుండి ${added || found.length} నంబర్లు లిస్ట్‌లో వచ్చాయి — ఊరు, పని సరిచూసి "పరిశీలనకు పంపండి" నొక్కండి`);
  };

  return (
    <section className="space-y-3 border-y py-4">
      <h2 className="text-xl font-bold">
        {admin
          ? 'సేవా నంబర్ల పరిశీలన · Contact review'
          : 'మీకు తెలిసిన సర్వీస్ ప్రొవైడర్స్ నంబర్లు ఇవ్వండి / Give Your Known Service Providers Numbers'}
      </h2>

      {!admin && (
        <>
          <p className="text-sm">
            మీకు తెలిసిన ఎలక్ట్రిషియన్, ప్లంబర్, మేసన్, కార్పెంటర్, డ్రైవర్, మెకానిక్ - ఎవరైనా సరే, వారి నంబర్ ఇక్కడ ఇవ్వండి. వారి అనుమతితోనే ఇవ్వండి. ఈ నంబర్లు ఇతరులకు కనిపించవు.
          </p>
          <p className="rounded-lg bg-amber-500/10 p-2 text-sm font-medium text-amber-800 dark:text-amber-300">
            కనీసం {MIN_PROVIDER_CONTACTS || 5} నిజమైన సర్వీస్ ప్రొవైడర్ నంబర్లు ఇచ్చి ఆమోదం పొందితే, 1 నెల ఉచితంగా గంట (Free Bell) యాక్టివేట్ అవుతుంది! (సాధారణ ప్లాన్లు: ₹349 / ₹749).
          </p>

          {fileImportOn && (
            <div className="flex flex-col gap-1.5">
              <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-md border-2 border-dashed border-input px-3 text-sm font-bold focus-within:ring-2 focus-within:ring-ring">
                <FileUp aria-hidden="true" className="size-5" />
                Upload Contacts (.vcf / .csv) · కాంటాక్ట్స్ ఫైల్ అప్‌లోడ్
                <input
                  type="file"
                  accept=".vcf,.csv,text/vcard,text/x-vcard,text/csv"
                  className="sr-only"
                  disabled={busy}
                  onChange={e => { void loadFile(e.target.files?.[0]); e.target.value = ''; }}
                />
              </label>
              <p className="text-xs leading-relaxed text-muted-foreground">
                ముందుగా కింద మొదటి వరుసలో ఊరి పేరు, పని రాయండి. ఫైల్‌లోని నంబర్లు అన్నీ అదే ఊరు, పనితో లిస్ట్‌లో నిండుతాయి. (ఫోన్ Contacts యాప్ → Export → .vcf ఫైల్)
              </p>
            </div>
          )}

          {rows.map((r, i) => (
            <div key={i} className="space-y-2 border-b pb-3">
              <div className="grid gap-2">
                <Input
                  aria-label={`ఊరి పేరు ${i + 1}`}
                  className="min-w-0 bg-job px-2 text-sm"
                  placeholder="ఊరి పేరు / Town Name"
                  value={r.town}
                  maxLength={80}
                  onChange={e => update(i, 'town', e.target.value)}
                />
                <Input
                  aria-label={`సేవ ${i + 1}`}
                  className="min-w-0 bg-vehicle px-2 text-sm"
                  list="provider-services"
                  placeholder="ఏ పని చేస్తారు? / What Work? (ఉదా: Electrician, Plumber)"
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

              <div className="flex items-center justify-end gap-2">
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
            <option value="ఎలక్ట్రిషియన్ · Electrician" />
            <option value="ప్లంబర్ · Plumber" />
            <option value="టెక్నీషియన్ · Technician" />
            <option value="మేసన్ · Mason" />
            <option value="కార్పెంటర్ · Carpenter" />
            <option value="డ్రైవర్ · Driver" />
            <option value="మెకానిక్ · Mechanic" />
          </datalist>

          <p className="text-sm font-medium">
            జోడించిన నంబర్లు: {rows.length} / కనీసం {MIN_PROVIDER_CONTACTS || 5}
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
              disabled={busy || !validProviderContacts(rows)}
              onClick={async () => {
                setBusy(true);
                try {
                  const { unique, duplicates } = dedupeByMobile(rows, row => row.mobile, (row, mobile) => ({ ...row, mobile }));
                  const result = await supabase.rpc('submit_provider_contacts', { _rows: unique });
                  if (result.error) throw result.error;
                  if (result.data) sendProviderContactsWhatsApp(result.data);
                  void saveCategoryContacts(unique.map(row => row.mobile), 'service_providers', 'provider');
                  const saved = result.data ? await savedInBatch(result.data) : null;
                  if (saved !== null) toast.info(duplicateSummary(saved, duplicates + (unique.length - saved)));
                  setRows([empty()]);
                  await qc.invalidateQueries({ queryKey: ['provider-contact-batches'] });
                  toast.success('నంబర్లు పరిశీలనకు పంపాం; అడ్మిన్ ఆమోదం తర్వాత 1 నెల ఉచిత గంట యాక్టివేట్ అవుతుంది');
                } catch {
                  toast.error('నంబర్లు భద్రపడలేదు; కనీసం 5 వేర్వేరు 10 అంకెల నంబర్లు ఇవ్వండి');
                } finally {
                  setBusy(false);
                }
              }}
            >
              పరిశీలనకు పంపండి · Submit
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
                          !window.confirm(`కనీసం ${MIN_PROVIDER_CONTACTS || 5} నిజమైన, అనుమతితో ఇచ్చిన నంబర్లు పరిశీలించారా? ఆమోదిస్తే 1 నెల ఉచిత గంట యాక్టివేట్ అవుతుంది.`)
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
