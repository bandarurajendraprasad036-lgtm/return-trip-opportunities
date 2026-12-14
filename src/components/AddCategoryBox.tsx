import { SIGN_IN_MESSAGE, signedInUserId } from '@/lib/bell-request';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { PlusCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { categoryInput, uniqueCategoryRows, type CategorySection } from '@/lib/discovery-categories';
import { addDiscoveryCategory } from '@/lib/discovery-category.functions';
import { useMe } from '@/lib/session';
import { BELL_BOARD_REFRESH_MS } from '@/lib/bell-board-refresh';
import { AdminBellRowAction } from '@/components/AdminBellRowAction';
import { blockProfanity, PROFANITY_MESSAGE } from '@/lib/profanity';

export function useAddedCategories(section: CategorySection) {
  return useQuery({ queryKey: ['discovery-categories', section], refetchInterval: BELL_BOARD_REFRESH_MS, queryFn: async () => {
    const result = await supabase.from('discovery_categories').select('id,name').eq('section', section).order('created_at');
    if (result.error) throw result.error;
    return uniqueCategoryRows(result.data);
  } });
}

export function AddCategoryBox({ label, section, placeholder = 'కొత్త రకం పేరు' }: { label: string; section: CategorySection; placeholder?: string | undefined }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const { data: me } = useMe();
  const save = useServerFn(addDiscoveryCategory);
  const qc = useQueryClient();
  const { data: categories = [] } = useAddedCategories(section);
  const submit = async () => {
    if (blockProfanity(name)) return;
    if (!me && !await signedInUserId()) { toast.error(SIGN_IN_MESSAGE); return; }
    const parsed = categoryInput.safeParse({ section, name });
    if (!parsed.success) { toast.error('రకం పేరు 2 నుంచి 40 అక్షరాల్లో రాయండి'); return; }
    setBusy(true);
    try { await save({ data: parsed.data }); await qc.invalidateQueries({ queryKey: ['discovery-categories', section] }); setName(''); }
    catch (error) { const message = error instanceof Error ? error.message : ''; toast.error(message.includes('BAD_CONTENT') ? PROFANITY_MESSAGE : message.includes('CATEGORY_LIMIT') ? 'ఈరోజు చేర్చిన రకాలు సరిపోతాయి; రేపు చేర్చండి' : 'రకం చేరలేదు; మళ్లీ ప్రయత్నించండి'); }
    finally { setBusy(false); }
  };
  return <div className="space-y-3 border-2 border-dashed border-primary p-3 rounded-lg">
    <Button variant="ghost" className="h-auto min-h-12 w-full justify-start whitespace-normal text-left text-lg font-bold text-primary" aria-expanded={open} onClick={() => setOpen(value => !value)}><PlusCircle className="size-7 shrink-0" />{label}</Button>
    {open && <form onSubmit={event => { event.preventDefault(); void submit(); }} className="flex items-center gap-2"><Input aria-label={placeholder} placeholder={placeholder} value={name} onChange={event => setName(event.target.value)} maxLength={40} translate="no" disabled={busy} className="min-w-0 flex-1" /><Button type="submit" size="icon" aria-label="రకం చేర్చండి" disabled={busy || name.trim().length < 2}><PlusCircle /></Button></form>}
    {open && categories.map(row => <div key={row.id} className="flex items-center gap-2"><span translate="no" className="min-w-0 flex-1 break-words">{row.name}</span><AdminBellRowAction id={row.id} source="category" section={section} /></div>)}
  </div>;
}
