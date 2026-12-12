const SOUND_START_MINUTE = 9 * 60;
const SOUND_END_MINUTE = 20 * 60 + 30;

function indiaMinute(date: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const value = (type: string) => Number(parts.find(p => p.type === type)?.value ?? 0);
  return value('hour') * 60 + value('minute');
}

/** Bell sound time lock: sound only from 9:00 AM to 8:30 PM India time; otherwise screen notice only. */
export function isBellNight(date: Date): boolean {
  const minute = indiaMinute(date);
  return minute < SOUND_START_MINUTE || minute >= SOUND_END_MINUTE;
}

export const BELL_SOUND_HOURS = '9:00 AM – 8:30 PM';
