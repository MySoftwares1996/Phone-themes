import type { InstalledApp } from '../modules/launcher-kit';

/** The App Library's groups, in the order shown, each with the words that put an app in it. */
const RULES = [
  ['Social', 'whatsapp telegram instagram facebook snapchat twitter x threads linkedin reddit messenger messages messaging signal discord pinterest sharechat moj josh gmail mail email outlook contacts phone dialer truecaller meet zoom skype duo viber arattai'],
  ['AI', 'chatgpt claude gemini copilot perplexity deepseek grok ai assistant openai anthropic'],
  ['Banking', 'bank banking wallet paytm phonepe bhim upi pay gpay money finance loan insurance lic invest investing trading demat stocks groww zerodha kite upstox angel yono sbi hdfc icici imobile axis kotak canara pnb bob idfc indusind union cred jupiter navi mobikwik fastag epf umang rbl mybank onescore cibil credit idbi indmoney slice freecharge bajaj finserv kreditbee moneyview'],
  ['Shopping', 'amazon flipkart myntra meesho ajio nykaa snapdeal shop shopping store mart bazaar olx blinkit zepto instamart bigbasket jiomart lenskart tatacliq croma decathlon ikea alibaba temu shein'],
  ['Food & Travel', 'swiggy zomato dominos pizza food eats restaurant kfc mcdonalds uber ola rapido irctc rail railway train flight indigo makemytrip goibibo redbus abhibus ixigo yatra cleartrip oyo airbnb booking travel trip maps metro bus cab'],
  ['Information & Reading', 'news inshorts dailyhunt eenadu sakshi hindu kindle pratilipi wikipedia magazine'],
  ['Media', 'youtube netflix hotstar jiohotstar jiocinema sonyliv zee5 aha sunnxt xstream prime spotify wynk gaana saavn jiosaavn music video videos player mxplayer vlc radio tv fm movies movie podcast zee bookmyshow jiotv mxtakatak erosnow hungama audible kuku'],
  ['Photos & Camera', 'camera photos photo gallery albums editor snapseed lightroom canva inshot capcut picsart'],
  ['Games', 'game games gaming ludo chess pubg bgmi freefire minecraft roblox candy crush puzzle racing cricket dream11 mpl carrom clash temple subway solitaire sudoku'],
  ['Work', 'office word excel powerpoint docs sheets slides drive onedrive dropbox teams slack notion adobe acrobat pdf reader scanner scan notes keep tasks todo keka darwinbox zoho tally attendance jira github workspace documents document wps polaris'],
  ['Health', 'health fit fitness workout yoga steps medical medicine pharmacy pharmeasy 1mg apollo practo doctor hospital cult period sleep meditation abha cowin aarogya'],
  ['Mobile & SIM', 'sim airtel jio myjio vi bsnl vodafone jiofiber recharge roaming oroaming'],
  ['Government', 'digilocker mparivahan aadhaar maadhaar uidai gov passport voter digiyatra'],
  ['Browsers & Search', 'browser chrome firefox edge brave opera google search lens internet vpn'],
  ['Utilities', 'calculator clock alarm calendar weather compass recorder torch flashlight translate magic remote print printer authenticator qr tools toolbox'],
  ['Phone System', 'settings files manager security cleaner backup clone keyboard gboard theme themes wallpaper market services support update'],
] as const;

/**
 * The words above sort an app finely; the boxes are the fewer ones an iPhone shows. Choices saved under the finer
 * names (an app moved, a box renamed) still count: they are read as the box that took them in.
 */
export const SHOWN_AS: Readonly<Record<string, string>> = {
  Media: 'Entertainment',
  AI: 'Productivity & Finance',
  Banking: 'Productivity & Finance',
  Work: 'Productivity & Finance',
  'Photos & Camera': 'Creativity',
  Shopping: 'Shopping & Travel',
  'Food & Travel': 'Shopping & Travel',
  Health: 'Health & Fitness',
  Government: 'Information & Reading',
  'Mobile & SIM': 'Utilities',
  'Browsers & Search': 'Utilities',
  'Phone System': 'Utilities',
};

/** Names where one word alone would mislead. Checked first. */
const PHRASES: [string, string][] = [
  ['play store', 'Phone System'],
  ['clone phone', 'Phone System'],
  ['phone clone', 'Phone System'],
  ['phone manager', 'Phone System'],
  ['amazon pay', 'Banking'],
  ['app market', 'Phone System'],
  ['app store', 'Phone System'],
];

export type AppGroup = {
  /** The group's id; its first name. */
  name: string;
  /** What it is called on screen, where that was changed. */
  title?: string;
  apps: InstalledApp[];
};

const GROUP_OF = new Map<string, string>(RULES.flatMap(([name, words]) => words.split(' ').map((w) => [w, name] as const)));

/** The phone's own apps belong with Phone System when nothing says more. */
const SYSTEM_PACKAGE = /^(com\.android\.|com\.google\.|com\.(oppo|coloros|oplus|heytap)\.)/;

const wordsOf = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

export function groupName(app: InstalledApp): string {
  const fine = fineName(app);
  return SHOWN_AS[fine] ?? fine;
}

function fineName(app: InstalledApp): string {
  const label = app.label.toLowerCase();
  const phrase = PHRASES.find(([p]) => label.includes(p));
  if (phrase) return phrase[1];
  // The name's last known word says what the app is: "Amazon Music" is music, "Google Pay" is paying.
  const fromLabel = wordsOf(label).reverse().find((w) => GROUP_OF.has(w));
  if (fromLabel) return GROUP_OF.get(fromLabel)!;
  // Then the package name. "com.google" and the like say who made it, not what it does.
  const parts = wordsOf(app.packageName.split('@')[0]).filter((w) => !['com', 'in', 'org', 'net', 'android', 'google', 'app', 'apps', 'mobile'].includes(w));
  const fromPackage = parts.reverse().find((w) => GROUP_OF.has(w));
  if (fromPackage) return GROUP_OF.get(fromPackage)!;
  return SYSTEM_PACKAGE.test(app.packageName) ? 'Phone System' : 'Other';
}

/** The groups that have apps, each with its apps in the order given. */
/** Every group there is, in the order the App Library shows them. */
export const GROUP_NAMES: string[] = ['Entertainment', 'Utilities', 'Creativity', 'Social', 'Productivity & Finance', 'Information & Reading', 'Shopping & Travel', 'Games', 'Health & Fitness', 'Other'];

/** The apps by group; `moves` holds the ones put somewhere else by hand (package name to group). */
export function groupApps(apps: InstalledApp[], moves: Readonly<Record<string, string>> = {}, custom: readonly string[] = []): AppGroup[] {
  const all = [...new Set([...GROUP_NAMES, ...custom])];
  const byName = new Map<string, InstalledApp[]>();
  for (const app of apps) {
    const moved = moves[app.packageName];
    const kept = moved && (custom.includes(moved) ? moved : (SHOWN_AS[moved] ?? moved));
    const name = kept && all.includes(kept) ? kept : groupName(app);
    const list = byName.get(name);
    if (list) list.push(app);
    else byName.set(name, [app]);
  }
  return all.flatMap((name) => {
    const found = byName.get(name);
    return found ? [{ name, apps: found }] : [];
  });
}
