export type Repeat = 'none' | 'month' | 'year';
/** What a countdown widget counts to; `date` is YYYY-MM-DD. */
export type Countdown = { title: string; date: string; repeat: Repeat };

export const isoDate = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Day `d` of a month, or its last day where the month is shorter. */
const clamped = (y: number, m: number, d: number) => Date.UTC(y, m, Math.min(d, new Date(Date.UTC(y, m + 1, 0)).getUTCDate()));

/** Whole days from `now`'s date to the next time the date comes round (negative: a one-off date gone by). */
export function daysUntil({ date, repeat }: Pick<Countdown, 'date' | 'repeat'>, now: Date): number {
  const [y, m, d] = date.split('-').map(Number);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  let target = Date.UTC(y, m - 1, d);
  if (repeat !== 'none' && target < today) {
    if (repeat === 'month') {
      target = clamped(now.getFullYear(), now.getMonth(), d);
      if (target < today) target = clamped(now.getFullYear(), now.getMonth() + 1, d);
    } else {
      target = clamped(now.getFullYear(), m - 1, d);
      if (target < today) target = clamped(now.getFullYear() + 1, m - 1, d);
    }
  }
  return Math.round((target - today) / 86_400_000);
}
