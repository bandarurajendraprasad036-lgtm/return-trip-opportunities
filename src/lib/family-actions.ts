import { supabase } from '@/integrations/supabase/client';
import { bellErrorMessage, retryBell } from '@/lib/bell-request';
import type { FamilyAction } from '@/lib/family-assistant';
import { vehicleBellLabel } from '@/lib/vehicle-demand';

/** `ok` = the alert really went out, so the avatar may say the cheerful "bell has gone" line. */
export type ActionOutcome = { say: string; ok?: boolean; needsLogin?: boolean; link?: { to: '/bell-board' | '/my-details' | '/auth'; label: string } };

const errorText = (error: unknown) => (error && typeof error === 'object' && 'message' in error ? String((error as { message: unknown }).message) : String(error ?? ''));

const ASK_ERRORS: Record<string, string> = {
  TOO_MANY_ASKS: 'ఈరోజు ఇప్పటికే 5 సార్లు అడిగారు. రేపు మళ్ళీ అడగండి, ఈలోపు వచ్చిన నంబర్లు మీ నోటిఫికేషన్లలో ఉంటాయి.',
  SERVICE_AREA_REQUIRED: 'ఊరి పేరు, పని పేరు స్పష్టంగా చెప్పండి.',
  BAD_CONTENT: 'అసభ్య పదాలు వాడకండి.',
};

/** Runs what the assistant decided, with the member's own session (their bells, their asks). */
export async function runFamilyAction(action: FamilyAction, signedIn: boolean): Promise<ActionOutcome | null> {
  if (action.type === 'none' || action.type === 'services_found' || action.type === 'safety_flagged' || action.type === 'change_photo' || action.type === 'share_gate') return null;
  if (!signedIn) return { say: 'దీనికోసం ముందుగా లాగిన్ అవ్వాలి. లాగిన్ అయ్యాక మళ్ళీ అడుగు, వెంటనే చేస్తాను.', needsLogin: true, link: { to: '/auth', label: 'లాగిన్ అవ్వండి' } };

  try {
    if (action.type === 'ask_town') {
      const { data, error } = await supabase.rpc('ask_town_for_number', { _category: action.category, _town: action.town });
      if (error) throw error;
      const result = data as { notified?: number; repeat?: boolean } | null;
      if (result?.repeat) return { say: 'ఈ నంబర్ కోసం ఇప్పటికే అడిగాం. ఎవరైనా ఇవ్వగానే మీ నోటిఫికేషన్లలో కనిపిస్తుంది.' };
      return (result?.notified ?? 0) > 0
        ? { say: `${action.town} లో ${result?.notified} మంది గాయత్రి కుటుంబ సభ్యులను అడిగాం. నంబర్ రాగానే మీకు నోటిఫికేషన్ వస్తుంది.`, ok: true }
        : { say: `${action.town} లో ఇంకా మన సభ్యులు తక్కువ. మీ ఊరి వాళ్ళను గాయత్రి వన్‌లో చేర్చితే ఇలాంటి నంబర్లు వెంటనే దొరుకుతాయి.` };
    }
    if (action.type === 'vehicle_bell') {
      // "గంట ఓకే": the bell is rung straight away for the member as a customer needing this vehicle.
      // Same bell as the vehicle page: a driver wanting a return load rings it as "వాహన ఓనర్", everyone else as customer.
      const role = action.role ?? 'customer';
      const vehicle = vehicleBellLabel(action.tonnage ? `${action.vehicle} (${action.tonnage})` : action.vehicle, role);
      await retryBell(() => supabase.rpc('ring_vehicle_demand_on_date', { _date: action.date, _category: 'returns', _from: action.from, _to: action.to, _vehicle: vehicle, _name_consent: false }));
      void import('@/components/VehicleDemandBell').then(({ alertRouteOwners }) => alertRouteOwners(action.from, action.to)).catch(() => {});
      if (role === 'owner') return { say: 'గంట ఓకే అయింది! మీ దారిలో లోడ్ కావాల్సిన వాళ్ళకు మీ వాహనం కనిపిస్తుంది. వాళ్ళు స్పందించగానే మీకు తెలుస్తుంది.', ok: true, link: { to: '/bell-board', label: 'గంట జాబితా చూడండి' } };
      return { say: 'గంట ఓకే అయింది! ఆ దారిలో వెళ్ళే డ్రైవర్లకు తెలియజేశాం. వాళ్ళు స్పందించగానే మీకు తెలుస్తుంది.', ok: true, link: { to: '/bell-board', label: 'గంట జాబితా చూడండి' } };
    }
    if (action.type === 'notify_providers') {
      const { error } = await supabase.rpc('request_service', { _service: action.service, _area: action.area });
      if (error) throw error;
      return { say: 'నమోదైన వాళ్ళకు తెలియజేశాం. ఎవరైనా స్పందించగానే మీకు నోటిఫికేషన్ వస్తుంది.', ok: true };
    }
  } catch (error) {
    const text = errorText(error);
    const known = Object.keys(ASK_ERRORS).find(key => text.includes(key));
    if (known) return { say: ASK_ERRORS[known]! };
    if (/PROFILE_REQUIRED/.test(text)) return { say: bellErrorMessage(error), link: { to: '/my-details', label: 'ప్రొఫైల్ పూర్తి చేయండి' } };
    return { say: bellErrorMessage(error) };
  }
  return null;
}
