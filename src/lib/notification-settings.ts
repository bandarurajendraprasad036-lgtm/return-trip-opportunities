export const NOTIFICATION_SETTINGS_KEY = 'notification_settings';

export const DEFAULT_PAYMENT_REMINDER = 'నమస్కారం అండి 🙏 మీకు నిరంతరం ఉపాధి & వాహన సమాచారం అందించడానికి మా \'గాయత్రి వన్\' సంస్థ నడవాలి. దయచేసి అర్థం చేసుకొని మీ అకౌంట్ యాక్టివేట్ చేసుకోగలరని మనవి';

export type NotificationSettings = {
  paymentReminderEnabled: boolean;
  paymentReminderText: string;
  paymentReminderHour: number;
  areaAlertsEnabled: boolean;
  areaAlertGapHours: number;
  liveTripAlertsEnabled: boolean;
  stopAlertMinutes: number;
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  paymentReminderEnabled: true,
  paymentReminderText: DEFAULT_PAYMENT_REMINDER,
  paymentReminderHour: 9,
  areaAlertsEnabled: true,
  areaAlertGapHours: 3,
  liveTripAlertsEnabled: true,
  stopAlertMinutes: 10,
};

const whole = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : fallback;
const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);

/** Accepts only known fields within safe ranges; anything else falls back to the default. */
export function parseNotificationSettings(raw: string | null | undefined): NotificationSettings {
  let parsed: Record<string, unknown> = {};
  try {
    const value: unknown = raw ? JSON.parse(raw) : {};
    if (value && typeof value === 'object' && !Array.isArray(value)) parsed = value as Record<string, unknown>;
  } catch { /* Defaults below. */ }
  const d = DEFAULT_NOTIFICATION_SETTINGS;
  const text = typeof parsed['paymentReminderText'] === 'string' ? parsed['paymentReminderText'].trim().slice(0, 500) : '';
  return {
    paymentReminderEnabled: flag(parsed['paymentReminderEnabled'], d.paymentReminderEnabled),
    paymentReminderText: text || d.paymentReminderText,
    paymentReminderHour: whole(parsed['paymentReminderHour'], 6, 21, d.paymentReminderHour),
    areaAlertsEnabled: flag(parsed['areaAlertsEnabled'], d.areaAlertsEnabled),
    areaAlertGapHours: whole(parsed['areaAlertGapHours'], 1, 48, d.areaAlertGapHours),
    liveTripAlertsEnabled: flag(parsed['liveTripAlertsEnabled'], d.liveTripAlertsEnabled),
    stopAlertMinutes: whole(parsed['stopAlertMinutes'], 5, 120, d.stopAlertMinutes),
  };
}
