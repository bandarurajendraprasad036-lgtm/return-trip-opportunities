import { useState } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FALLBACK_ROLES, roleFromStorage, roleLabel as roleName, useProfileRoles, type ProfileRole } from '@/lib/profile-options';

type FoundUser = {
  id: string;
  full_name: string;
  location: string;
  phone: string;
  program: { member_kind: string; occupation: string; category: string; categories: string[] } | null;
};

function describeRole(user: FoundUser, roles: readonly ProfileRole[]) {
  if (!user.program) return 'వివరాలు ఇంకా ఇవ్వలేదు';
  const role = roleFromStorage(user.program.member_kind, user.program.occupation, roles);
  const categories = user.program.categories?.length ? user.program.categories.join(', ') : user.program.category;
  return `${roleName(role, roles)} • ${categories}`;
}

/** Admin-only search and edit for any user's name and place. Access is enforced by the admin RLS policy on profiles. */
export function AdminProfileEditor() {
  const roles = useProfileRoles().data ?? FALLBACK_ROLES;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FoundUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [editing, setEditing] = useState<FoundUser | null>(null);
  const [saving, setSaving] = useState(false);

  const search = async () => {
    // Strip characters that have meaning inside a PostgREST or() filter.
    const term = query.trim().replace(/[,()%*\\]/g, ' ').trim();
    if (term.length < 2) return;
    setSearching(true);
    try {
      const found = await supabase
        .from('profiles')
        .select('id,full_name,location,phone')
        .or(`full_name.ilike.%${term}%,phone.ilike.%${term}%,location.ilike.%${term}%`)
        .limit(15);
      if (found.error) {
        setResults([]);
        return;
      }
      const ids = found.data.map(row => row.id);
      const programs = ids.length
        ? await supabase.from('account_programs').select('user_id,member_kind,occupation,category,categories').in('user_id', ids)
        : { data: [] as { user_id: string; member_kind: string; occupation: string; category: string; categories: string[] }[] };
      const byUser = new Map((programs.data ?? []).map(row => [row.user_id, row]));
      setResults(found.data.map(row => ({ ...row, program: byUser.get(row.id) ?? null })));
    } finally {
      setSearching(false);
    }
  };

  const save = async () => {
    if (!editing) return;
    const fullName = editing.full_name.trim();
    const location = editing.location.trim();
    if (!fullName || !location) {
      toast.info('పేరు, ఊరు రెండూ రాయండి');
      return;
    }
    setSaving(true);
    try {
      const result = await supabase
        .from('profiles')
        .update({ full_name: fullName.slice(0, 80), location: location.slice(0, 80) })
        .eq('id', editing.id)
        .select('id');
      if (result.error || !result.data?.length) {
        toast.info('ఈ యూజర్ వివరాలు మార్చడానికి అనుమతి లేదు');
        return;
      }
      toast.success('యూజర్ వివరాలు మార్చబడ్డాయి');
      setResults(prev => prev.map(user => (user.id === editing.id ? { ...editing, full_name: fullName, location } : user)));
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-primary/40 bg-primary/5 p-3">
      <Button type="button" variant={open ? 'default' : 'outline'} className="min-h-11 justify-start gap-2" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <ShieldCheck className="size-4" aria-hidden="true" />
        అడ్మిన్ ఎడిట్ · Admin edit
      </Button>

      {open && (
        <>
          <form
            className="flex gap-2"
            onSubmit={event => {
              event.preventDefault();
              void search();
            }}
          >
            <Input
              aria-label="యూజర్ వెతకండి"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="పేరు, ఫోన్ నంబర్ లేదా ఊరు"
              maxLength={60}
              className="min-w-0 flex-1 bg-card"
            />
            <Button type="submit" size="icon" aria-label="వెతకండి" disabled={searching}>
              <Search className="size-4" aria-hidden="true" />
            </Button>
          </form>

          {!editing && results.length > 0 && (
            <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
              {results.map(user => (
                <li key={user.id} className="flex items-center justify-between gap-2 rounded-lg border bg-card p-2 text-sm">
                  <div className="min-w-0" translate="no">
                    <p className="truncate font-bold">{user.full_name || 'పేరు లేదు'} · {user.phone || 'ఫోన్ లేదు'}</p>
                    <p className="truncate text-muted-foreground">{user.location || '-'} • {describeRole(user, roles)}</p>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={() => setEditing({ ...user })}>
                    ఎడిట్
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {editing && (
            <div className="flex flex-col gap-2 rounded-lg border bg-card p-3 text-sm">
              <div className="flex items-center justify-between font-bold">
                <span translate="no">యూజర్: {editing.phone || editing.full_name}</span>
                <button type="button" className="text-muted-foreground underline" onClick={() => setEditing(null)}>
                  మూసివేయండి
                </button>
              </div>
              <Label htmlFor="admin-edit-name">పేరు</Label>
              <Input id="admin-edit-name" translate="no" value={editing.full_name} maxLength={80} onChange={event => setEditing({ ...editing, full_name: event.target.value })} />
              <Label htmlFor="admin-edit-place">ఊరు / ప్రాంతం</Label>
              <Input id="admin-edit-place" translate="no" value={editing.location} maxLength={80} onChange={event => setEditing({ ...editing, location: event.target.value })} />
              <p className="text-muted-foreground">విభాగం: {describeRole(editing, roles)}</p>
              <Button type="button" className="min-h-11" disabled={saving} onClick={() => void save()}>
                భద్రపరచండి · Save
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
