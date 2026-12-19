import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  PROFILE_CATEGORIES_QUERY, PROFILE_ROLES_QUERY, ROLE_KIND_LABELS, useProfileCategories, useProfileRoles,
  type CategoryGroup, type RoleKind,
} from '@/lib/profile-options';

export type Draft = { id?: string | undefined; te: string; en: string; extra: string };
const KINDS = Object.keys(ROLE_KIND_LABELS) as RoleKind[];
const GROUPS: { value: CategoryGroup; label: string }[] = [
  { value: 'service', label: 'పని / సర్వీస్ విభాగాలు' },
  { value: 'business', label: 'వ్యాపార విభాగాలు' },
];

const failText = (message: string) =>
  message.includes('duplicate') || message.includes('unique') ? 'ఈ పేరు ఆల్రెడీ లిస్ట్‌లో ఉంది' : 'సేవ్ కాలేదు · Not saved';

export function DraftForm({ idPrefix, draft, onChange, onCancel, onSubmit, busy, kindPicker, kindOptions, kindLabel = 'ఈ పాత్ర ఏ రకం? · Works like' }: {
  idPrefix: string; draft: Draft; onChange: (draft: Draft) => void; onCancel: () => void; onSubmit: () => void; busy: boolean; kindPicker: boolean;
  kindOptions?: readonly { value: string; label: string }[]; kindLabel?: string;
}) {
  const options = kindOptions ?? KINDS.map(kind => ({ value: kind, label: ROLE_KIND_LABELS[kind] }));
  return (
    <form className="flex flex-col gap-2 rounded-lg border border-primary/50 p-3" onSubmit={event => { event.preventDefault(); onSubmit(); }}>
      <Label htmlFor={`${idPrefix}-te`}>తెలుగు పేరు</Label>
      <Input id={`${idPrefix}-te`} value={draft.te} maxLength={60} required onChange={event => onChange({ ...draft, te: event.target.value })} />
      <Label htmlFor={`${idPrefix}-en`}>English name</Label>
      <Input id={`${idPrefix}-en`} value={draft.en} maxLength={60} onChange={event => onChange({ ...draft, en: event.target.value })} />
      {kindPicker && <>
        <Label htmlFor={`${idPrefix}-kind`}>{kindLabel}</Label>
        <select id={`${idPrefix}-kind`} className="h-11 rounded-md border bg-card px-3 text-base" value={draft.extra} onChange={event => onChange({ ...draft, extra: event.target.value })}>
          {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" className="min-h-10" disabled={busy || !draft.te.trim()}>సేవ్ · Save</Button>
        <Button type="button" size="sm" variant="outline" className="min-h-10" disabled={busy} onClick={onCancel}>రద్దు</Button>
      </div>
    </form>
  );
}

export function ItemRow({ title, detail, onEdit, onDelete, busy }: { title: string; detail?: string; onEdit: () => void; onDelete: () => void; busy: boolean }) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-lg border bg-card p-2">
      <div className="min-w-0">
        <p className="break-words font-bold" translate="no">{title}</p>
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      </div>
      <div className="flex shrink-0 gap-1">
        <Button type="button" size="icon" variant="outline" className="size-10" aria-label={`${title} మార్చండి`} disabled={busy} onClick={onEdit}><Pencil aria-hidden="true" /></Button>
        <Button type="button" size="icon" variant="outline" className="size-10" aria-label={`${title} తొలగించండి`} disabled={busy} onClick={onDelete}><Trash2 aria-hidden="true" /></Button>
      </div>
    </li>
  );
}

/** Admin: add, edit and delete the roles (పాత్ర) and categories (విభాగం) shown in every member's profile form. */
export function AdminProfileOptions() {
  const qc = useQueryClient();
  const roles = useProfileRoles();
  const categories = useProfileCategories();
  const [group, setGroup] = useState<CategoryGroup>('service');
  const [roleDraft, setRoleDraft] = useState<Draft | null>(null);
  const [categoryDraft, setCategoryDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const roleRows = roles.data ?? [];
  const categoryRows = categories.data?.[group] ?? [];
  const fromDatabase = !roles.isPlaceholderData && roleRows.every(row => row.id);

  const run = async (work: () => PromiseLike<{ error: { message: string } | null }>, success: string, queryKey: readonly string[]) => {
    setBusy(true);
    try {
      const { error } = await work();
      if (error) { toast.error(failText(error.message)); return false; }
      toast.success(success);
      await qc.invalidateQueries({ queryKey });
      return true;
    } finally {
      setBusy(false);
    }
  };

  const saveRole = async () => {
    if (!roleDraft) return;
    const fields = { name_te: roleDraft.te.trim(), name_en: roleDraft.en.trim(), kind: roleDraft.extra };
    const saved = roleDraft.id
      ? await run(() => supabase.from('profile_roles').update(fields).eq('id', roleDraft.id!), 'పాత్ర మార్చాం', PROFILE_ROLES_QUERY)
      : await run(() => supabase.from('profile_roles').insert({
        ...fields, value: `r-${crypto.randomUUID().slice(0, 8)}`, sort_order: (roleRows.at(-1)?.sort_order ?? 0) + 10,
      }), 'కొత్త పాత్ర యాడ్ అయింది', PROFILE_ROLES_QUERY);
    if (saved) setRoleDraft(null);
  };

  const deleteRole = async (id: string, title: string) => {
    if (roleRows.length <= 1) { toast.info('కనీసం ఒక పాత్ర ఉండాలి'); return; }
    if (!confirm(`"${title}" పాత్ర తొలగించాలా? ఇప్పటికే ఇది ఎంచుకున్నవాళ్ళ వివరాలు అలాగే ఉంటాయి.`)) return;
    await run(() => supabase.from('profile_roles').delete().eq('id', id), 'పాత్ర తొలగించాం', PROFILE_ROLES_QUERY);
  };

  const saveCategory = async () => {
    if (!categoryDraft) return;
    const te = categoryDraft.te.trim();
    const en = categoryDraft.en.trim();
    const saved = categoryDraft.id
      ? await run(() => supabase.from('profile_categories').update({ name_te: te, name_en: en }).eq('id', categoryDraft.id!), 'విభాగం మార్చాం', PROFILE_CATEGORIES_QUERY)
      : await run(() => supabase.from('profile_categories').insert({
        category_group: group, value: en || te, name_te: te, name_en: en, sort_order: (categoryRows.at(-1)?.sort_order ?? 0) + 10,
      }), 'కొత్త విభాగం యాడ్ అయింది', PROFILE_CATEGORIES_QUERY);
    if (saved) setCategoryDraft(null);
  };

  const deleteCategory = async (id: string, title: string) => {
    if (!confirm(`"${title}" విభాగం తొలగించాలా? ఇప్పటికే ఇది ఎంచుకున్నవాళ్ళ వివరాలు అలాగే ఉంటాయి.`)) return;
    await run(() => supabase.from('profile_categories').delete().eq('id', id), 'విభాగం తొలగించాం', PROFILE_CATEGORIES_QUERY);
  };

  if (roles.isError || categories.isError) return <p role="alert">లిస్ట్ రాలేదు. పేజీ రీఫ్రెష్ చేయండి.</p>;

  return (
    <div className="flex flex-col gap-5 text-sm">
      <p className="leading-relaxed text-muted-foreground">
        ఇక్కడ మార్చినవి వెంటనే అందరి &quot;నా వివరాలు&quot; ఫారమ్‌లో కనిపిస్తాయి. తొలగించినా, ఇప్పటికే దాన్ని ఎంచుకున్నవాళ్ళ వివరాలు మారవు.
      </p>

      <section className="flex flex-col gap-2" aria-labelledby="admin-roles-title">
        <div className="flex items-center justify-between gap-2">
          <h3 id="admin-roles-title" className="text-base font-bold">పాత్రలు · Roles</h3>
          <Button type="button" size="sm" className="min-h-10" disabled={busy || !fromDatabase} onClick={() => setRoleDraft({ te: '', en: '', extra: 'service' })}>
            <Plus aria-hidden="true" />యాడ్
          </Button>
        </div>
        {roleDraft && !roleDraft.id && <DraftForm idPrefix="role-new" draft={roleDraft} onChange={setRoleDraft} onCancel={() => setRoleDraft(null)} onSubmit={() => void saveRole()} busy={busy} kindPicker />}
        <ul className="flex flex-col gap-2">
          {roleRows.map(role => roleDraft?.id && roleDraft.id === role.id
            ? <li key={role.value}><DraftForm idPrefix={`role-${role.value}`} draft={roleDraft} onChange={setRoleDraft} onCancel={() => setRoleDraft(null)} onSubmit={() => void saveRole()} busy={busy} kindPicker /></li>
            : <ItemRow key={role.value} title={role.en && role.en !== role.te ? `${role.te} / ${role.en}` : role.te} detail={ROLE_KIND_LABELS[role.kind]} busy={busy || !role.id}
                onEdit={() => setRoleDraft({ id: role.id, te: role.te, en: role.en, extra: role.kind })} onDelete={() => void deleteRole(role.id!, role.te)} />)}
        </ul>
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="admin-categories-title">
        <div className="flex items-center justify-between gap-2">
          <h3 id="admin-categories-title" className="text-base font-bold">విభాగాలు · Categories</h3>
          <Button type="button" size="sm" className="min-h-10" disabled={busy || categories.isPlaceholderData} onClick={() => setCategoryDraft({ te: '', en: '', extra: '' })}>
            <Plus aria-hidden="true" />యాడ్
          </Button>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="ఏ లిస్ట్">
          {GROUPS.map(item => (
            <Button key={item.value} type="button" size="sm" className="min-h-10" variant={group === item.value ? 'default' : 'outline'} aria-pressed={group === item.value}
              onClick={() => { setGroup(item.value); setCategoryDraft(null); }}>{item.label}</Button>
          ))}
        </div>
        {categoryDraft && !categoryDraft.id && <DraftForm idPrefix="category-new" draft={categoryDraft} onChange={setCategoryDraft} onCancel={() => setCategoryDraft(null)} onSubmit={() => void saveCategory()} busy={busy} kindPicker={false} />}
        <ul className="flex flex-col gap-2">
          {categoryRows.map(item => categoryDraft?.id && categoryDraft.id === item.id
            ? <li key={item.value}><DraftForm idPrefix={`category-${item.id}`} draft={categoryDraft} onChange={setCategoryDraft} onCancel={() => setCategoryDraft(null)} onSubmit={() => void saveCategory()} busy={busy} kindPicker={false} /></li>
            : <ItemRow key={item.value} title={item.en && item.en !== item.te ? `${item.te} / ${item.en}` : item.te} busy={busy || !item.id}
                onEdit={() => setCategoryDraft({ id: item.id, te: item.te, en: item.en, extra: '' })} onDelete={() => void deleteCategory(item.id!, item.te)} />)}
        </ul>
      </section>
    </div>
  );
}
