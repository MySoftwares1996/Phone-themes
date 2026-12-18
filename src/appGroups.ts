import { useSyncExternalStore } from 'react';
import type { ComponentProps } from 'react';
import type Ionicons from '@expo/vector-icons/Ionicons';

import { noted } from './support/errorLog';
import { LauncherKit, type InstalledApp } from '../modules/launcher-kit';

type IconName = ComponentProps<typeof Ionicons>['name'];

export type AppGroup = { id: string; name: string; icon: IconName; color: string; match?: RegExp };

/**
 * The groups apps are sorted into by what they are for. The first one that matches the app's name or package
 * wins, so the order matters. The user can move any app to another group (see `setAppGroup`).
 */
export const APP_GROUPS: AppGroup[] = [
  {
    id: 'finance',
    name: 'Banking & Finance',
    icon: 'card',
    color: '#34C759',
    match:
      /\b(bank|banking|finance|financial|fintech|wallet|upi|bhim|paytm|phonepe|gpay|gpay|paisa|pay|payments?|loan|credit|debit|cred|insurance|invest\w*|stocks?|trading|demat|mutual|fund|groww|zerodha|kite|upstox|angel|tax|epf|nps|emi|forex|crypto|coin|sbi|yono|hdfc|icici|axis|kotak|pnb|canara|baroda|bob|idfc|indusind|federal|bandhan|rbl|mobikwik|freecharge|slice|jupiter|navi|fi money|billdesk|razorpay|amazonpay|sbicard|lic)\b/,
  },
  {
    id: 'shopping',
    name: 'Shopping',
    icon: 'bag-handle',
    color: '#FF9F0A',
    match: /\b(shop|shopping|amazon|flipkart|myntra|meesho|ajio|nykaa|snapdeal|mart|bazaar|olx|deals?|offers?|sale|coupon|retail|jiomart|bigbasket|blinkit|zepto|instamart|lenskart|firstcry|tatacliq|croma|decathlon)\b/,
  },
  {
    id: 'food',
    name: 'Food & Delivery',
    icon: 'restaurant',
    color: '#FF6B35',
    match: /\b(food|swiggy|zomato|dominos|pizza|kfc|mcdonalds|restaurant|eats|delivery|dineout|eatsure|cafe|starbucks|catering)\b/,
  },
  {
    id: 'travel',
    name: 'Travel & Maps',
    icon: 'airplane',
    color: '#0A84FF',
    match:
      /\b(travel|maps?|navigation|uber|ola|rapido|irctc|railway|rail|train|flight|airlines?|indigo|makemytrip|goibibo|cleartrip|redbus|abhibus|yatra|ixigo|booking|hotel|oyo|trip|taxi|cab|metro|fastag|waze|transit|bus)\b/,
  },
  {
    id: 'social',
    name: 'Social',
    icon: 'people',
    color: '#FF375F',
    match:
      /\b(facebook|instagram|snapchat|twitter|threads|linkedin|reddit|pinterest|tumblr|tiktok|sharechat|moj|koo|quora|social|dating|tinder|bumble|discord|clubhouse)\b/,
  },
  {
    id: 'comms',
    name: 'Messages & Calls',
    icon: 'chatbubbles',
    color: '#32ADE6',
    match:
      /\b(whatsapp|telegram|signal|messenger|messages?|messaging|sms|mms|chat|dialer|phone|contacts?|call|calls|truecaller|skype|zoom|meet|duo|hangouts|viber|line|wechat|mail|gmail|email|outlook)\b/,
  },
  {
    id: 'media',
    name: 'Video & Music',
    icon: 'play-circle',
    color: '#BF5AF2',
    match:
      /\b(youtube|netflix|prime video|hotstar|jiocinema|sonyliv|zee5|voot|spotify|gaana|wynk|saavn|jiosaavn|music|video|videos|player|vlc|mx|podcast|radio|audio|tv|movies?|cinema|stream\w*|ott|shorts|reels|anime)\b/,
  },
  {
    id: 'games',
    name: 'Games',
    icon: 'game-controller',
    color: '#FF453A',
    match: /\b(game|games|gaming|play games|ludo|chess|pubg|bgmi|freefire|minecraft|roblox|candy|carrom|puzzle|racing|arcade|casino|cricket|dream11|mpl|clash|subway|temple run)\b/,
  },
  {
    id: 'photo',
    name: 'Photo & Camera',
    icon: 'camera',
    color: '#64D2FF',
    match: /\b(camera|photos?|gallery|picture|pictures|image|images|editor|snapseed|lightroom|photoshop|canva|capcut|inshot|selfie|collage|wallpaper|wallpapers|filter)\b/,
  },
  {
    id: 'work',
    name: 'Work & Productivity',
    icon: 'briefcase',
    color: '#5E5CE6',
    match:
      /\b(office|word|excel|powerpoint|docs?|sheets?|slides|drive|notes?|keep|notion|evernote|calendar|tasks?|todo|teams|slack|trello|attendance|hr|payroll|pdf|scanner|files?|dropbox|onedrive|work|jira|github|code|keka|greythr|zoho|adobe)\b/,
  },
  {
    id: 'news',
    name: 'News & Reading',
    icon: 'newspaper',
    color: '#AC8E68',
    match: /\b(news|times|hindu|dailyhunt|inshorts|magazine|read|reader|books?|kindle|pocket|medium|blog|wikipedia|epaper|newspaper|eenadu|sakshi)\b/,
  },
  {
    id: 'health',
    name: 'Health & Fitness',
    icon: 'fitness',
    color: '#00C7BE',
    match: /\b(health|fit|fitness|workout|yoga|step|steps|tracker|pharmacy|pharmeasy|1mg|medicine|doctor|medical|hospital|diet|calorie|meditation|sleep|period|water|cult)\b/,
  },
  {
    id: 'edu',
    name: 'Education',
    icon: 'school',
    color: '#FFD60A',
    match: /\b(learn|learning|education|school|college|university|course|courses|class|classes|exam|study|byju|unacademy|vedantu|duolingo|coursera|udemy|khan|dictionary|translate|nptel|edu|mba)\b/,
  },
  {
    id: 'tools',
    name: 'Tools & System',
    icon: 'construct',
    color: '#8E8E93',
    match:
      /\b(settings?|system|tools?|utility|utilities|clean\w*|cleaner|battery|calculator|clock|alarm|flashlight|torch|compass|weather|browser|chrome|firefox|vpn|security|antivirus|launcher|keyboard|gboard|backup|files|manager|store|play store|vending|theme|themes|gemini|assistant|chatgpt|copilot|tmobile|airtel|jio|myjio|bsnl|vodafone|verizon)\b/,
  },
  { id: 'other', name: 'Other', icon: 'apps', color: '#98989F' },
];

const OTHER = APP_GROUPS[APP_GROUPS.length - 1];
const KEY = 'appGroups';

// ---- the user's own choices (an app moved from one group to another) ------------------------------

let overrides: Record<string, string> = load();
const listeners = new Set<() => void>();

function load(): Record<string, string> {
  try {
    const raw = LauncherKit?.getSetting(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, string>;
  } catch {
    // fall back to the automatic groups
  }
  return {};
}

/** Move an app to a group; `null` puts it back where it belongs automatically. */
export function setAppGroup(packageName: string, groupId: string | null) {
  const next = { ...overrides };
  if (groupId == null) delete next[packageName];
  else next[packageName] = groupId;
  overrides = next;
  try {
    LauncherKit?.setSetting(KEY, JSON.stringify(next));
  } catch (e) {
    // kept for this run only
    noted('AppGroups')(e);
  }
  listeners.forEach((l) => l());
}

export function useAppGroupChoices(): Record<string, string> {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => overrides,
    () => overrides,
  );
}

/** Words in a package name that say nothing about what the app is for. */
const PACKAGE_NOISE = /\b(com|org|net|in|co|io|app|apps|android|mobile|google|www|oppo|coloros|oplus|heytap|samsung|miui|xiaomi|client|main|free|lite|pro)\b/g;

/** The longest word or phrase of `text` that a group's rule matches (longer = more specific: "prime video" beats "amazon"). */
function bestGroup(text: string): AppGroup | undefined {
  let best: AppGroup | undefined;
  let bestLength = 0;
  for (const g of APP_GROUPS) {
    if (!g.match) continue;
    const all = text.match(new RegExp(g.match.source, 'g'));
    if (!all) continue;
    const longest = all.reduce((n, m) => Math.max(n, m.length), 0);
    if (longest > bestLength) {
      best = g;
      bestLength = longest;
    }
  }
  return best;
}

/** The phone's own apps (Android, Google services, the maker's tools) belong with Tools when nothing says more. */
const SYSTEM_PACKAGE = /^(com\.android\.|com\.google\.android\.(gms|googlequicksearchbox|apps\.(safetyhub|wellbeing|restore|setupwizard))|com\.(oppo|coloros|oplus|heytap|samsung|miui|xiaomi)\.|android$)/;

/**
 * The group an app is sorted into by itself (ignoring what the user chose). In this order: what the app's NAME says
 * (the most specific word wins, so "Amazon Prime Video" is Video, not Shopping), then Android's own category for it,
 * then the words of its package name (without "com", "android", "google"...), then the phone's own apps → Tools.
 */
export function autoGroup(app: InstalledApp): AppGroup {
  const byLabel = bestGroup(app.label.toLowerCase());
  if (byLabel) return byLabel;
  const byCategory = app.category === undefined ? undefined : CATEGORY_GROUP[app.category];
  const fromCategory = byCategory && APP_GROUPS.find((g) => g.id === byCategory);
  if (fromCategory) return fromCategory;
  const words = app.packageName.replace(/[._@]/g, ' ').toLowerCase().replace(PACKAGE_NOISE, ' ');
  const byPackage = bestGroup(words);
  if (byPackage) return byPackage;
  if (SYSTEM_PACKAGE.test(app.packageName)) return APP_GROUPS.find((g) => g.id === 'tools') ?? OTHER;
  return OTHER;
}

/** ApplicationInfo.CATEGORY_* → our group (games 0, audio 1, video 2, image 3, social 4, news 5, maps 6, productivity 7, accessibility 8). */
const CATEGORY_GROUP: Record<number, string> = {
  0: 'games',
  1: 'media',
  2: 'media',
  3: 'photo',
  4: 'social',
  5: 'news',
  6: 'travel',
  7: 'work',
};

export function groupOf(app: InstalledApp, choices: Record<string, string>): AppGroup {
  const picked = choices[app.packageName];
  return APP_GROUPS.find((g) => g.id === picked) ?? autoGroup(app);
}

export type GroupSection = { group: AppGroup; apps: InstalledApp[] };

/** Every group that has apps, in the fixed order, each with its apps by name. */
export function buildGroups(apps: InstalledApp[], choices: Record<string, string>): GroupSection[] {
  const map = new Map<string, InstalledApp[]>();
  for (const app of apps) {
    const g = groupOf(app, choices);
    const list = map.get(g.id);
    if (list) list.push(app);
    else map.set(g.id, [app]);
  }
  return APP_GROUPS.filter((g) => map.has(g.id)).map((group) => ({
    group,
    apps: map.get(group.id)!.sort((a, b) => a.label.localeCompare(b.label)),
  }));
}

/** "#RRGGBB" + alpha → rgba(). */
export function tint(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
