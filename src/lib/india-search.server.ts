import { lookupKey, MISS_RETRY_DAYS, originalNumbers, SERPER_FREE_SEARCHES, serperKey, type SerperPlace } from '@/lib/india-search';

/**
 * Tier 2: Google Business Profile numbers through Serper (google.serper.dev/places), saved to Supabase so the
 * same town + service never costs a search again. Returns how many original numbers were saved. Never throws:
 * no key, used-up quota or any failure returns 0, and the town's 100-member alert (tier 3) takes over.
 */
export async function searchGoogleBusiness(categoryEn: string, categoryTe: string, townEn: string, townTe: string) {
  const key = serperKey(process.env['SERPER_API_KEY']);
  const category = (categoryEn || categoryTe).trim().slice(0, 60);
  const town = (townEn || townTe).trim().slice(0, 80);
  if (!key || category.length < 2 || town.length < 2) return 0;
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const cacheKey = lookupKey(category, town);
    const since = new Date(Date.now() - MISS_RETRY_DAYS * 86_400_000).toISOString();
    const [{ count: used }, { data: recent }] = await Promise.all([
      supabaseAdmin.from('india_lookups').select('id', { count: 'exact', head: true }).eq('status', 'ok'),
      supabaseAdmin.from('india_lookups').select('id').eq('lookup_key', cacheKey).gte('created_at', since).limit(1),
    ]);
    if (recent?.length) return 0;
    const limit = Number(process.env['SERPER_SEARCH_LIMIT']) || SERPER_FREE_SEARCHES;
    if ((used ?? 0) >= limit) return 0;

    const response = await fetch('https://google.serper.dev/places', {
      method: 'POST',
      headers: { 'X-API-KEY': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: `${category} in ${town}`, gl: 'in', hl: 'en' }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      // 400 / 403 "Not enough credits" = the free searches are used up.
      await supabaseAdmin.from('india_lookups').insert({ lookup_key: cacheKey, status: response.status === 400 || response.status === 403 ? 'quota' : 'failed' });
      console.error('serper places failed', response.status);
      return 0;
    }
    const body = await response.json() as { places?: SerperPlace[] };
    const numbers = originalNumbers(Array.isArray(body.places) ? body.places : []);
    await supabaseAdmin.from('india_lookups').insert({ lookup_key: cacheKey, found: numbers.length, status: 'ok' });
    if (!numbers.length) return 0;
    const savedTown = (townTe || townEn).trim().slice(0, 80);
    const savedCategory = (categoryTe || categoryEn).trim().slice(0, 60);
    const { error } = await supabaseAdmin.from('india_numbers').upsert(
      numbers.map(number => ({ name: number.name, phone: number.phone, category: savedCategory, town: savedTown, address: number.address, place_cid: number.placeCid })),
      { onConflict: 'phone,category', ignoreDuplicates: true },
    );
    if (error) { console.error('india numbers not saved', error.message); return 0; }
    // English names too, so either spelling finds them next time.
    if (categoryEn && categoryTe && townEn) {
      await supabaseAdmin.from('india_numbers').upsert(
        numbers.map(number => ({ name: number.name, phone: number.phone, category: categoryEn.trim().slice(0, 60), town: townEn.trim().slice(0, 80), address: number.address, place_cid: number.placeCid })),
        { onConflict: 'phone,category', ignoreDuplicates: true },
      );
    }
    return numbers.length;
  } catch (error) {
    console.error('google business search unavailable', error instanceof Error ? error.message : error);
    return 0;
  }
}
