/** The week of the year as calendars in India and Europe count it (ISO 8601: weeks start on Monday). */
export function weekNumber(now: Date) {
  // The Thursday of this week decides which year the week belongs to.
  const thursday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
  const first = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  return Math.floor((thursday.getTime() - first) / 86_400_000 / 7) + 1;
}

/** Days after today until the year ends. */
export function daysLeftInYear(now: Date) {
  return (Date.UTC(now.getFullYear(), 11, 31) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000;
}

export const SOUND = ['Ring', 'Vibrate', 'Silent'];
export const SOUND_SIGN = ['notifications-outline', 'phone-portrait-outline', 'notifications-off-outline'] as const;
