import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { categoryInput } from '@/lib/discovery-categories';
import { checkPostText } from '@/lib/moderation.functions';
import { freeWorkCategory } from '@/lib/free-work';

async function requireAdmin(supabase: typeof import('@/integrations/supabase/client')['supabase'], userId: string) {
  const [role, allowed] = await Promise.all([
    supabase.rpc('has_role', { _user_id: userId, _role: 'admin' }),
    supabase.rpc('account_allowed', { _uid: userId }),
  ]);
  if (role.error) throw role.error;
  if (!role.data || allowed.error || !allowed.data) throw new Error('ADMIN_ONLY');
}

export const adminAddDiscoveryCategory = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => categoryInput.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const existing = await supabaseAdmin.from('discovery_categories').select('id,name').eq('section', data.section);
    if (existing.error) throw existing.error;
    const duplicate = existing.data.find(row => freeWorkCategory(row.name) === freeWorkCategory(data.name));
    if (duplicate) return duplicate.id;

    const moderation = await checkPostText({ data: { text: data.name } });
    if (!moderation.ok) throw new Error('BAD_CONTENT');
    const result = await supabaseAdmin.rpc('add_discovery_category', {
      _section: data.section,
      _name: data.name,
      _creator: context.userId,
    });
    if (result.error) throw result.error;
    return result.data;
  });

export const adminRenameDiscoveryCategory = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = categoryInput.pick({ name: true }).parse(input);
    const id = (input as { id?: unknown }).id;
    if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error('INVALID_CATEGORY');
    return { id, name: parsed.name };
  })
  .handler(async ({ data, context }) => {
    await requireAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const current = await supabaseAdmin.from('discovery_categories').select('section,name').eq('id', data.id).maybeSingle();
    if (current.error) throw current.error;
    if (!current.data) throw new Error('CATEGORY_NOT_FOUND');

    const categories = await supabaseAdmin.from('discovery_categories').select('id,name').eq('section', current.data.section).neq('id', data.id);
    if (categories.error) throw categories.error;
    if (categories.data.some(row => freeWorkCategory(row.name) === freeWorkCategory(data.name))) throw new Error('CATEGORY_EXISTS');

    const updated = await supabaseAdmin.from('discovery_categories').update({ name: data.name }).eq('id', data.id);
    if (updated.error) throw updated.error;

    // Keep saved work/service bells in sync with the renamed category.
    if (['work-wanted', 'work-offered', 'service-providers', 'service-wanted'].includes(current.data.section)) {
      const entries = await supabaseAdmin.from('free_work_entries').update({ category: data.name }).eq('section', current.data.section).eq('category', current.data.name);
      if (entries.error) throw entries.error;
      const interests = await supabaseAdmin.from('free_work_interests').update({ category: data.name }).eq('section', current.data.section).eq('category', current.data.name);
      if (interests.error) throw interests.error;
    }
    return true;
  });

export const adminDeleteDiscoveryCategory = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = categoryInput.shape.section.parse((input as { section?: unknown })?.section);
    const id = (input as { id?: unknown })?.id;
    if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error('INVALID_CATEGORY');
    return { id, section: parsed };
  })
  .handler(async ({ data, context }) => {
    await requireAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const result = await supabaseAdmin.from('discovery_categories').delete().eq('id', data.id).eq('section', data.section).select('id').maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) throw new Error('CATEGORY_NOT_FOUND');
    return true;
  });
