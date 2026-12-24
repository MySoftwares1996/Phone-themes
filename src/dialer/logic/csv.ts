import {CallEntry, typeLabel} from './recents';

function field(s: string): string {
  // Neutralise spreadsheet formula injection ("=", "@") for text columns, then quote when needed.
  const safe = s.length > 0 && '=@\t\r'.includes(s[0]) ? `'${s}` : s;
  return /[,"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

function stamp(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** Call history as a CSV spreadsheet. */
export function toCsv(calls: CallEntry[], nameOf: (c: CallEntry) => string | null): string {
  const lines = ['Number,Name,Type,Date,Duration (seconds)'];
  for (const c of calls) {
    lines.push([field(c.number), field(nameOf(c) ?? ''), typeLabel(c.type), stamp(c.date), String(c.durationSec)].join(','));
  }
  return lines.join('\n') + '\n';
}
