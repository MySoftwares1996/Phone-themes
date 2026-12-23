import { Platform } from 'react-native';

/** The pages Settings has, in the order of the list. Everything else is a section on one of them. */
export type Route = 'look' | 'home' | 'panels' | 'alerts' | 'phone' | 'help';

export const PAGE_TITLES: Record<Route, string> = {
  look: 'Colours & wallpaper',
  home: 'Home & App Library',
  panels: 'Panels & status bar',
  alerts: 'Notifications & Live Alerts',
  phone: 'Phone & permissions',
  help: 'Updates & help',
};

/** The sections a search result can jump to. */
export type SectionId =
  | 'colours'
  | 'wallpaper'
  | 'theme'
  | 'layout'
  | 'icons'
  | 'library'
  | 'widgets'
  | 'open'
  | 'status'
  | 'gestures'
  | 'live'
  | 'alerts'
  | 'setup'
  | 'running'
  | 'updates'
  | 'report';

export type SearchEntry = { title: string; route: Route; section: SectionId; words?: string };

/** Oppo, Realme and OnePlus phones (ColorOS / OxygenOS) have the Auto-start screen the row opens. */
export const IS_COLOROS = /oppo|realme|oneplus/i.test(
  `${Platform.OS === 'android' ? (Platform.constants?.Manufacturer ?? '') : ''} ${Platform.OS === 'android' ? (Platform.constants?.Brand ?? '') : ''}`,
);

/** Everything the Settings search finds: a name, where it is, and other words people may type. */
export const SEARCH: SearchEntry[] = [
  { title: 'Colours', route: 'look', section: 'colours', words: 'colors light dark auto material you scheme' },
  { title: 'Wallpaper', route: 'look', section: 'wallpaper', words: 'background photo lock screen picture' },
  { title: 'Same wallpaper on lock screen', route: 'look', section: 'wallpaper', words: 'lock' },
  { title: 'Theme', route: 'look', section: 'theme', words: 'colours colors look style' },
  { title: 'Animations', route: 'look', section: 'theme', words: 'motion parallax zoom' },
  { title: 'Live wallpaper', route: 'look', section: 'theme', words: 'moving light' },
  { title: 'Layout', route: 'home', section: 'layout', words: 'home screen pages widgets standard drawer' },
  { title: 'Icons per row', route: 'home', section: 'layout', words: 'columns rows grid' },
  { title: 'Rows per screen', route: 'home', section: 'layout', words: 'grid icons apps' },
  { title: 'Main home screen', route: 'home', section: 'layout', words: 'first page start' },
  { title: 'Clock', route: 'home', section: 'layout', words: 'clock style time date' },
  { title: 'Unread badges', route: 'home', section: 'layout', words: 'notification count dots' },
  { title: 'App icon style', route: 'home', section: 'icons', words: 'glass original themed vivid tinted' },
  { title: 'Icon size', route: 'home', section: 'icons', words: 'big small' },
  { title: 'Icon spacing', route: 'home', section: 'icons', words: 'gap padding' },
  { title: 'App screen opens on', route: 'home', section: 'library', words: 'app library all apps groups drawer chips' },
  { title: 'Widget look', route: 'home', section: 'widgets', words: 'soft dark light clear glass text readable' },
  { title: 'Place the widgets', route: 'home', section: 'widgets', words: 'top middle bottom position placement align' },
  { title: 'Auto height', route: 'home', section: 'widgets', words: 'size tall short length widget' },
  { title: 'Open from any app', route: 'panels', section: 'open', words: 'swipe top edge panel quick settings control notification centre' },
  { title: 'Swipe from the very top', route: 'panels', section: 'open', words: 'accessibility service handles' },
  { title: 'Status row', route: 'panels', section: 'status', words: 'status bar battery signal clock every app' },
  { title: 'Text colour on the home screen', route: 'panels', section: 'status', words: 'status bar clock white black dark light wallpaper contrast auto' },
  { title: 'Battery percentage', route: 'panels', section: 'status', words: 'battery percent number inside outside hide show' },
  { title: 'Mobile signal & call pill', route: 'panels', section: 'status', words: 'sim phone access' },
  { title: 'Double-tap to lock', route: 'panels', section: 'gestures', words: 'gestures lock screen home status bar tap' },
  { title: 'Double tap to wake', route: 'panels', section: 'gestures', words: 'gestures display wake screen' },
  { title: 'Live Alerts', route: 'alerts', section: 'live', words: 'capsule bubble island progress rides orders timers' },
  { title: 'Charging animation', route: 'alerts', section: 'alerts', words: 'charger battery power' },
  { title: 'Frosted notification banner', route: 'alerts', section: 'alerts', words: 'banner heads up floating popup notification card' },
  { title: 'Notification access', route: 'alerts', section: 'alerts', words: 'notifications music playing' },
  { title: 'Setup', route: 'phone', section: 'setup', words: 'health permissions check allow' },
  { title: 'Default home app', route: 'phone', section: 'setup', words: 'home app launcher default apps' },
  { title: 'Wi‑Fi name', route: 'phone', section: 'setup', words: 'wifi wi-fi network location internet' },
  { title: 'Show setup prompts again', route: 'phone', section: 'setup', words: 'cards prompts' },
  { title: 'Run without battery limits', route: 'phone', section: 'running', words: 'battery keep running closes' },
  ...(IS_COLOROS ? [{ title: 'Auto-start', route: 'phone', section: 'running', words: 'colorOS start by itself' } as SearchEntry] : []),
  { title: 'Software update', route: 'help', section: 'updates', words: 'version runtime check restart ota newest app apk install features' },
  { title: 'Send report to Claude', route: 'help', section: 'report', words: 'help problem report crash log bug' },
];

export function searchSettings(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return SEARCH.filter((e) => {
    const hay = `${e.title} ${PAGE_TITLES[e.route]} ${e.words ?? ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
