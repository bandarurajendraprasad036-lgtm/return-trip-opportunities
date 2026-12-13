import { useRef, useState } from 'react';
import { useNavigate, Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Bell, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle, DialogClose } from '@/components/ui/dialog';
import { useMe } from '@/lib/session';
import { useAddedCategories } from './AddCategoryBox';
import { addDiscoveryCategory } from '@/lib/discovery-category.functions';
import { freeWorkClientAction } from '@/lib/free-work-client';
import { ANYWHERE_AREA, FREE_WORK_LABELS, MAX_SERVICE_CATEGORIES, isJobSection, type FreeWorkSection } from '@/lib/free-work';
import { resolveServiceCategory } from '@/lib/service-category-display';
import { AdminBellRowAction } from '@/components/AdminBellRowAction';
import { bellErrorMessage, SIGN_IN_MESSAGE, signedInUserId } from '@/lib/bell-request';
import { IncomingBellList } from '@/components/IncomingBellList';
import { postingLimit } from '@/lib/bell-details';
import { PostingLimitShare } from '@/components/PostingLimitShare';
import { blockProfanity, PROFANITY_MESSAGE } from '@/lib/profanity';

export function FreeWorkBox({ section, area: chosenArea }: { section: FreeWorkSection; area: string }) {
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [limitReached, setLimitReached] = useState(false);
  const [categoryFeedback, setCategoryFeedback] = useState('');
  const [anywhere, setAnywhere] = useState(false);
  const saving = useRef(false);
  const { data: me } = useMe();
  const { data: categories = [] } = useAddedCategories(section);
  const qc = useQueryClient();
  const nav = useNavigate();
  const add = useServerFn(addDiscoveryCategory);
  const act = freeWorkClientAction;
  const names = categories.map(row => row.name);
  const openCategory = (category: string) => { setExpanded(false); void nav({ to: '/bell-board', search: { section, category } }); };
  const refresh = async () => { await Promise.all([qc.invalidateQueries({ queryKey: ['free-work'] }), qc.invalidateQueries({ queryKey: ['free-work-interests'] })]); };
  const action = async (action: 'category' | 'ring' | 'chat', category = selected, row?: { id: string; source: string }): Promise<boolean> => {
    if (!me && !await signedInUserId()) { toast.error(SIGN_IN_MESSAGE); return false; }
    // No chosen village yet: use the place already saved in the member's own profile.
    const area = isJobSection(section) && anywhere ? ANYWHERE_AREA : chosenArea.trim().replaceAll('/', '').trim() ? chosenArea : (me?.profile?.location ?? '');
    if (action === 'category' && !area.trim().replaceAll('/', '').trim()) { toast.error('మీ ఊరు / వాడ పేరు రాయండి'); return false; }
    setBusy(true);
    try {
      const source = row?.source;
      const result = await act({ data: { action, section, category, area, id: row?.id ?? '', source: source === 'post' || source === 'provider' || source === 'interest' ? source : 'entry' } });
      await refresh();
      if (action === 'chat') { if (result.target) await nav({ to: '/chat/$userId', params: { userId: result.target }, search: { post: undefined } }); else toast.info('ఇది మీ సొంత నమోదు'); }
      else {
        // Truthful status: a queued notice is not proof that the other phone received it.
        const count = result.rung ?? 0;
        if (count === 0) toast.info('మీ గంట నమోదైంది. ఇప్పుడు ఈ ప్రాంతంలో ఈ కేటగిరీకి ఎదుటివారు ఎవరూ లేరు; ఎవరైనా చేరితే వారికి సూచన వెళ్తుంది.', { duration: 9000 });
        else toast.success(`${count} మందికి సూచన పంపే ఏర్పాటు చేశాం; సుమారు ఒక నిమిషంలో వారి యాప్ నోటిఫికేషన్లలో చేరుతుంది. వారు తమ ఫోన్‌లో "గంట సూచనలు అనుమతించండి" నొక్కి ఉంటేనే ఫోన్‌కు శబ్దంతో వస్తుంది. వారు చూశారో లేదో ఇక్కడ తెలియదు.`, { duration: 12000 });
      }
      return true;
    } catch (error) {
      if (error instanceof Error && error.message.includes('SERVICE_LIMIT')) { toast.error(`ఒకరు గరిష్టంగా ${MAX_SERVICE_CATEGORIES} సర్వీసులు మాత్రమే ఎంచుకోవచ్చు`); return false; }
      if (postingLimit(error)) setLimitReached(true); toast.error(bellErrorMessage(error), { duration: 8000 }); return false;
    }
    finally { setBusy(false); }
  };
  const saveCategory = async () => {
    if (saving.current || name.trim().length < 2 || blockProfanity(name)) return;
    const resolved = resolveServiceCategory(name, names);
    if (resolved.exists) { setName(''); setSelected(resolved.name); setCategoryFeedback(`ఈ కేటగిరీ ఆల్రెడీ ఉంది: ${resolved.name}`); return; }
    if (!me && !await signedInUserId()) { toast.error(SIGN_IN_MESSAGE); return; }
    saving.current = true;
    setBusy(true);
    try { await add({ data: { section, name: resolved.name } }); setSelected(resolved.name); await qc.invalidateQueries({ queryKey: ['discovery-categories', section] }); setName(''); setCategoryFeedback('కొత్త కేటగిరీ చేరింది'); }
    catch (error) { toast.error(error instanceof Error && error.message.includes('BAD_CONTENT') ? PROFANITY_MESSAGE : 'కేటగిరీ చేరలేదు; మళ్లీ ప్రయత్నించండి'); }
    finally { saving.current = false; setBusy(false); }
  };
  return <div className="min-w-0 space-y-2" data-free-work={section}>
    <Button className="h-auto min-h-16 w-full whitespace-normal px-2" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{FREE_WORK_LABELS[section]}</Button>
    <Dialog open={expanded} onOpenChange={setExpanded}><DialogContent aria-describedby={undefined} className="inset-0! left-0! top-0! h-dvh! max-h-dvh! w-full! max-w-none! translate-x-0! translate-y-0! overflow-y-auto rounded-none! bg-royal! text-on-royal content-start px-4 py-5 sm:left-1/2! sm:max-w-[480px]! sm:translate-x-[-50%]! [&>button]:hidden">
      <DialogTitle className="min-w-0 break-words leading-normal tracking-normal">{FREE_WORK_LABELS[section]}</DialogTitle>
      <div className="space-y-4">
      <Button asChild variant="outline" className="h-auto min-h-14 w-full whitespace-normal"><Link to="/bell-board" search={{ section }}><Bell />గంట కొట్టిన వాళ్ళు</Link></Button>
      {!me && <Button asChild variant="outline" className="h-auto w-full whitespace-normal"><Link to="/auth">ప్రవేశించండి</Link></Button>}
      <IncomingBellList section={section} hideEmpty />
      {limitReached && <PostingLimitShare />}
      {isJobSection(section) ? <fieldset className="space-y-2 rounded-md border border-primary p-3">
        <legend className="px-1 font-bold">నేను ఎక్కడ పని చేస్తాను?</legend>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant={anywhere ? 'outline' : 'default'} aria-pressed={!anywhere} className="h-auto min-h-12 whitespace-normal" onClick={() => setAnywhere(false)}>ఈ ఊరిలో మాత్రమే</Button>
          <Button type="button" variant={anywhere ? 'default' : 'outline'} aria-pressed={anywhere} className="h-auto min-h-12 whitespace-normal" onClick={() => setAnywhere(true)}>ఎక్కడైనా · Anywhere</Button>
        </div>
        <p className="text-sm leading-relaxed">ఉద్యోగం + ఊరు (లేదా ఎక్కడైనా) రెండూ సరిపోతేనే గంట వెళ్తుంది. డిసెంబర్ 31, 2026 వరకు జాబ్ ఇవ్వడం ఉచితం; రోజుకు 5 సూచనలు.</p>
      </fieldset> : section === 'service-providers' && <p className="rounded-md border border-primary p-3 text-sm leading-relaxed">
        మీరు 2 నుండి {MAX_SERVICE_CATEGORIES} సర్వీసులు ఎంచుకోవచ్చు (ఉదా: ప్లంబర్ + ఎలక్ట్రీషియన్). మీ ఏరియాలో ఎవరైనా గంట కొడితే ఉచితంగా సూచన వస్తుంది; రోజుకు 5 సార్లు.
      </p>}
      <section className="space-y-2 rounded-md border border-primary p-3" data-box="categories">
        <h3 className="font-bold">కేటగిరీలు</h3>
        <div className="flex flex-wrap gap-2">{categories.map(row => <div key={row.id} className="flex max-w-full items-center rounded-md border border-primary bg-card">
          <Button variant="ghost" aria-pressed={selected === row.name} className="h-auto min-h-12 min-w-0 whitespace-normal px-3 text-left text-lg" onClick={() => openCategory(row.name)}><span translate="no" className="break-words">{row.name}</span></Button>
          <Button variant="ghost" size="icon" className="size-11 shrink-0 border-l border-border" title={`${row.name} గంట`} aria-label={`${row.name} గంట`} disabled={busy} onClick={() => { setSelected(row.name); void action('category', row.name).then(ok => { if (ok) openCategory(row.name); }); }}><Bell className="size-4" /></Button>
          <AdminBellRowAction id={row.id} source="category" section={section} />
        </div>)}</div>
      </section>
      <form onSubmit={event => { event.preventDefault(); void saveCategory(); }} className="space-y-2 rounded-md border border-primary p-3" data-box="new-category">
        <label className="block break-words text-sm" htmlFor={`category-${section}`}>పైన సూచించిన కేటగిరీల్లో మీకు సంబంధించిన కేటగిరీ లేకపోతే, ఇక్కడ కొత్తగా క్రియేట్ చేసుకోండి</label>
        <div className="flex gap-1"><Input id={`category-${section}`} aria-label="కొత్త కేటగిరీ" value={name} onChange={event => { setName(event.target.value); setCategoryFeedback(''); }} maxLength={40} translate="no" disabled={busy} className="min-w-0" /><Button type="submit" size="icon" title="కేటగిరీ చేర్చండి" aria-label="కేటగిరీ చేర్చండి" disabled={busy || name.trim().length < 2}><Plus /></Button></div>
        {categoryFeedback && <p role="status" className="text-sm">{categoryFeedback}</p>}
      </form>
      <DialogClose asChild><Button variant="outline" className="h-auto min-h-14 w-full text-lg">వెనక్కి</Button></DialogClose>
      </div>
    </DialogContent></Dialog>
  </div>;
}
