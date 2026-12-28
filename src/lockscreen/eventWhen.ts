import type { CalendarEvent } from '../../modules/launcher-kit';

/**
 * When the next event is, in words. An all-day one is stored as midnight UTC of its date, so its date is read there.
 * `day` is '' for today, and `time` is '' for an all-day event.
 */
export function eventWhen(event: Pick<CalendarEvent, 'begin' | 'allDay'>, now: Date) {
  const at = new Date(event.begin);
  const [y, m, d] = event.allDay
    ? [at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()]
    : [at.getFullYear(), at.getMonth(), at.getDate()];
  const days = Math.round((Date.UTC(y, m, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
  const weekday = new Date(y, m, d).toLocaleDateString([], { weekday: 'short' });
  // A week ahead falls on today's weekday again: the date says which.
  const day = days <= 0 ? '' : days === 1 ? 'Tomorrow' : days < 7 ? weekday : `${weekday} ${d}`;
  const time = event.allDay ? '' : at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const line = event.allDay ? (day ? `${day}, all day` : 'All day today') : day ? `${day} ${time}` : `Next ${time}`;
  return { day, weekday, time, line };
}
