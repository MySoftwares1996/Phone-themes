import {isBlankNumber, sameNumber} from './dial';

export interface CallEntry {
  id: number;
  number: string;
  name: string | null;
  type: number;
  date: number;
  durationSec: number;
}

// android.provider.CallLog.Calls types
export const CALL_INCOMING = 1;
export const CALL_OUTGOING = 2;
export const CALL_MISSED = 3;
export const CALL_VOICEMAIL = 4;
export const CALL_REJECTED = 5;
export const CALL_BLOCKED = 6;

export const isMissed = (type: number) => type === CALL_MISSED || type === CALL_REJECTED;

export function typeLabel(type: number): string {
  switch (type) {
    case CALL_INCOMING: return 'Incoming';
    case CALL_OUTGOING: return 'Outgoing';
    case CALL_MISSED: return 'Missed';
    case CALL_REJECTED: return 'Declined';
    case CALL_VOICEMAIL: return 'Voicemail';
    case CALL_BLOCKED: return 'Blocked';
    default: return 'Call';
  }
}

export interface CallGroup {
  latest: CallEntry;
  count: number;
  /** Every call folded into this row (newest first). */
  ids: number[];
}

/** Same caller if the numbers match; calls with no number (private/unknown) are never merged. */
export function sameCaller(a: CallEntry, b: CallEntry): boolean {
  if (isBlankNumber(a.number) || isBlankNumber(b.number)) return a.id === b.id;
  return sameNumber(a.number, b.number);
}

/**
 * Collapses consecutive calls from the same caller ("Meena (3)"). Missed ones are not folded under one that was made or answered:
 * the row shows only the newest of them, and a missed call stood nowhere in the list.
 */
export function groupCalls(list: CallEntry[]): CallGroup[] {
  const out: CallGroup[] = [];
  let i = 0;
  while (i < list.length) {
    let j = i + 1;
    while (j < list.length && isMissed(list[i].type) === isMissed(list[j].type) && sameCaller(list[i], list[j])) j++;
    out.push({latest: list[i], count: j - i, ids: list.slice(i, j).map(c => c.id)});
    i = j;
  }
  return out;
}

export type DayBucket = 'today' | 'yesterday' | 'earlier';

function dayStart(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function bucketOf(dateMs: number, nowMs: number): DayBucket {
  const today = dayStart(nowMs);
  const y = new Date(today);
  y.setDate(y.getDate() - 1);
  if (dateMs >= today) return 'today';
  if (dateMs >= y.getTime()) return 'yesterday';
  return 'earlier';
}

export type RecentRow = {kind: 'header'; bucket: DayBucket} | {kind: 'group'; group: CallGroup};

/** Date headings interleaved with call groups. */
export function toRows(groups: CallGroup[], nowMs: number): RecentRow[] {
  const rows: RecentRow[] = [];
  let last: DayBucket | null = null;
  for (const g of groups) {
    const b = bucketOf(g.latest.date, nowMs);
    if (b !== last) {
      rows.push({kind: 'header', bucket: b});
      last = b;
    }
    rows.push({kind: 'group', group: g});
  }
  return rows;
}
