/**
 * Spots promotional calls from the number alone (works offline, sends nothing anywhere). India's regulator
 * makes every telemarketer call from a 140-series number; 1600-series numbers are banks and services sending
 * real alerts, so they are not touched. Mirrors SpamFilter.kt, which does the actual rejecting.
 */
export function isPromoNumber(number: string | null | undefined): boolean {
  const d = (number ?? '').replace(/\D/g, '');
  let n: string;
  if (d.length === 12 && d.startsWith('91')) n = d.slice(2);
  else if (d.length === 14 && d.startsWith('0091')) n = d.slice(4);
  else if (d.length === 11 && d.startsWith('0')) n = d.slice(1);
  else if (d.length === 10) n = d;
  else return false;
  return n.startsWith('140');
}

/** Key that makes every way of writing a number compare equal (no +91 or 0091, no leading 0, no spaces). */
export function numberKey(number: string): string {
  const d = number.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) return d.slice(2);
  if (d.length === 14 && d.startsWith('0091')) return d.slice(4);
  if (d.length === 11 && d.startsWith('0')) return d.slice(1);
  return d;
}

/**
 * A pre-filled "new issue" page for sharing a spam number with the community list. Opened only when the user
 * chooses it; the number is not sent anywhere until they press Submit on that page.
 */
export const SPAM_REPO = 'MySoftwares1996/Dialer';

export function spamReportUrl(number: string): string {
  const title = `Spam number: ${number}`;
  const body = `Please add this number to spam-list/spam.txt:\n\n${number}\n\nWhat kind of calls? (sales, scam, ...):`;
  return `https://github.com/${SPAM_REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}&labels=spam`;
}
