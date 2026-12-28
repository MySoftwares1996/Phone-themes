import {sameNumber} from './dial';

/** Recordings are saved as Call_YYYYMMDD_HHMMSS_<number or name>.m4a. */
export interface RecordingName {
  date: number | null;
  label: string;
}

export function parseRecording(file: string): RecordingName {
  const m = /^Call_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})_?(.*?)(\.[a-z0-9]+)?$/i.exec(file);
  if (!m) return {date: null, label: file.replace(/\.[^.]+$/, '')};
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  return {date: d.getTime(), label: m[7]};
}

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9+]/g, '');
const lastDigits = (s: string) => s.replace(/\D/g, '').slice(-7);

/**
 * Whether a call with a number (or, for older files named after the contact, a name) has one of these recordings. The
 * files are read once, however many calls are asked about.
 */
export function recordedCalls(files: string[]): (number: string, name?: string | null) => boolean {
  const numbers = new Map<string, string[]>();
  const names = new Set<string>();
  for (const file of files) {
    const {label} = parseRecording(file);
    if (label.replace(/\D/g, '').length >= 7) {
      const key = lastDigits(label);
      numbers.set(key, [...(numbers.get(key) ?? []), label]);
      // A label in letters this cannot read (Telugu, Hindi) says nothing: it matched every such name.
    } else if (squash(label)) names.add(squash(label));
  }
  return (number, name) =>
    numbers.get(lastDigits(number))?.some(label => sameNumber(label, number)) === true || (!!name && names.has(squash(name).slice(0, 24)));
}

/** True when the recording is of a call with this number (or, for older files named after the contact, this name). */
export const recordingMatches = (file: string, number: string, name?: string | null): boolean => recordedCalls([file])(number, name);
