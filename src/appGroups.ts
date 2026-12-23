import type { InstalledApp } from '../modules/launcher-kit';

/** The App Library's groups, in the order shown. An app goes to the first group with a word found in it. */
const RULES = [
  ['Social', 'whatsapp telegram instagram facebook snapchat twitter linkedin reddit messenger message chat signal discord pinterest sharechat mail gmail outlook contacts phone dialer truecaller meet zoom'],
  ['Banking', 'bank wallet paytm phonepe bhim upi pay money finance loan insurance invest trading groww zerodha yono hdfc icici axis kotak sbi cred'],
  ['Shopping', 'amazon flipkart myntra meesho ajio nykaa snapdeal shop store mart olx blinkit zepto swiggy zomato food bigbasket'],
  ['Games', 'game ludo chess pubg bgmi freefire minecraft roblox candy puzzle racing cricket dream11 carrom clash'],
  ['Media', 'youtube netflix hotstar prime spotify music video player camera photos gallery radio tv movie saavn gaana wynk'],
  ['Tools', 'settings calculator clock calendar files notes weather browser chrome maps drive docs translate torch compass recorder security cleaner backup manager'],
] as const;

export type AppGroup = { name: string; apps: InstalledApp[] };

export function groupName(app: InstalledApp): string {
  const label = app.label.toLowerCase();
  const pkg = app.packageName.toLowerCase();
  // The app's own name says most; its package name is the second guess. Short words must match a whole word.
  const has = (text: string, word: string) =>
    word.length > 3 ? text.includes(word) : new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(text);
  for (const text of [label, pkg]) {
    const found = RULES.find(([, words]) => words.split(' ').some((w) => has(text, w)));
    if (found) return found[0];
  }
  return 'Other';
}

/** The groups that have apps, each with its apps in the order given. */
export function groupApps(apps: InstalledApp[]): AppGroup[] {
  const byName = new Map<string, InstalledApp[]>();
  for (const app of apps) {
    const name = groupName(app);
    byName.set(name, [...(byName.get(name) ?? []), app]);
  }
  return [...RULES.map(([name]) => name), 'Other'].flatMap((name) => {
    const found = byName.get(name);
    return found ? [{ name, apps: found }] : [];
  });
}
