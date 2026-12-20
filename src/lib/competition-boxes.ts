import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type CompetitionOption = { id: string; label: string; votes: number; pct: number };
export type CompetitionBox = {
  id: string; title: string; note: string | null; allow_suggestions: boolean; total: number; my_vote: string | null;
  /** Only present while the admin's prize money switch is ON. */
  prize: string | null;
  options: CompetitionOption[];
};
export type AdminCompetitionOption = { id: string; label: string; sort: number; status: 'approved' | 'pending'; suggested_by: string; votes: number };
export type AdminCompetitionBox = {
  id: string; title: string; note: string | null; sort: number; active: boolean; allow_suggestions: boolean;
  prize_enabled: boolean; prize_text: string | null;
  total: number; unverified: number; options: AdminCompetitionOption[];
};

export const SITE_LINK = 'https://www.gayatrione.com';
export const SHARE_BUTTON_LABEL = '📲 WhatsApp లో షేర్ చేయండి — మీ ఫ్రెండ్స్ కూడా ఓటు వేస్తారు!';
const plainTitle = (title: string) => title.replace(/\s*\((?:Fan Voting)\)\s*$/i, '').trim();

/** Message friends receive: who the member voted for (when known), the contest, and the site link. */
export function voteShareText(boxTitle: string, votedFor?: string | null) {
  const contest = plainTitle(boxTitle);
  const opening = votedFor
    ? `🗳️ నేను "${contest}" పోటీలో *${votedFor}* కి ఓటు వేశాను! 🔥`
    : `🗳️ "${contest}" — లైవ్ ఓటింగ్ జరుగుతోంది! 🔥`;
  return `${opening}\n\nమీ ఫేవరెట్ ఎవరు? ఇప్పుడే గంట కొట్టి, మీ మొబైల్ నంబర్ ఇచ్చి మీ ఓటు వేయండి — ఎవరు ముందంజలో ఉన్నారో లైవ్ స్కోర్ చూడండి! 🏆\n\n👉 ${SITE_LINK}\n\n— గాయత్రి వన్ (Gayatri One)`;
}

export const whatsappShareUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

export const COMPETITION_BOARD_QUERY = ['competition-board'] as const;
export const ADMIN_COMPETITION_QUERY = ['admin-competition-boxes'] as const;

/** Fired by a vote button when the visitor still has to ring the bell and sign in; BellJoin opens its flow. */
export const RING_BELL_EVENT = 'gayatri:ring-bell';
export const BELL_VOTE_NOTICE = '🔔 మీరు గంట కొట్టి మీ మొబైల్ నంబర్ ఇస్తేనే మీ ఓటు కౌంట్ అవుతుంది!';

/** Live boxes with counts and %, newest every 15 seconds. */
export function useCompetitionBoard(enabled = true) {
  return useQuery({
    queryKey: COMPETITION_BOARD_QUERY,
    enabled,
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('competition_board');
      if (error) throw error;
      return (data ?? []) as unknown as CompetitionBox[];
    },
  });
}

const ERRORS: Record<string, string> = {
  OPTION_NOT_FOUND: 'ఈ ఆప్షన్ ఇప్పుడు లేదు',
  ALREADY_VOTED: 'ఈ పోటీలో మీరు ఇప్పటికే ఓటు వేశారు',
  MOBILE_USED: 'ఈ మొబైల్ నంబర్ తో ఈ పోటీలో ఇప్పటికే ఓటు పడింది',
  DEVICE_USED: 'ఈ ఫోన్ నుండి ఈ పోటీలో ఇప్పటికే ఓటు పడింది',
  SUGGESTIONS_CLOSED: 'ఈ పోటీలో సూచనలు ఇప్పుడు తీసుకోవడం లేదు',
  TOO_MANY_SUGGESTIONS: 'మీ 3 సూచనలు అడ్మిన్ ఆమోదం కోసం వేచి ఉన్నాయి',
  ALREADY_LISTED: 'ఈ పేరు ఇప్పటికే లిస్టులో ఉంది',
  LABEL_REQUIRED: 'పేరు రాయండి',
  TITLE_REQUIRED: 'పోటీ పేరు రాయండి',
};

export function competitionErrorMessage(error: unknown, fallback: (error: unknown) => string) {
  const text = typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : String(error ?? '');
  const key = Object.keys(ERRORS).find(k => text.includes(k));
  return key ? ERRORS[key]! : fallback(error);
}
