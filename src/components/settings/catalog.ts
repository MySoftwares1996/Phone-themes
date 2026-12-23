/** The pages Settings has, in the order of the list. Everything else is a section on one of them. */
export type Route = 'look' | 'home' | 'help';

export const PAGE_TITLES: Record<Route, string> = {
  look: 'Colours & wallpaper',
  home: 'Home & App Library',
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
  | 'updates'
  | 'report';

export type SearchEntry = { title: string; route: Route; section: SectionId; words?: string };

/** Everything the Settings search finds: a name, where it is, and other words people may type. */
export const SEARCH: SearchEntry[] = [
  { title: 'Colours', route: 'look', section: 'colours', words: 'colors light dark auto material you scheme' },
  { title: 'Wallpaper', route: 'look', section: 'wallpaper', words: 'background photo lock screen picture' },
  { title: 'Same wallpaper on lock screen', route: 'look', section: 'wallpaper', words: 'lock' },
  { title: 'Theme', route: 'look', section: 'theme', words: 'colours colors look style' },
  { title: 'Animations', route: 'look', section: 'theme', words: 'motion parallax zoom' },
  { title: 'Charging animation', route: 'look', section: 'theme', words: 'charger battery power' },
  { title: 'Live wallpaper', route: 'look', section: 'theme', words: 'moving light' },
  { title: 'Layout', route: 'home', section: 'layout', words: 'home screen pages widgets standard drawer' },
  { title: 'Icons per row', route: 'home', section: 'layout', words: 'columns rows grid' },
  { title: 'Rows per screen', route: 'home', section: 'layout', words: 'grid icons apps' },
  { title: 'Main home screen', route: 'home', section: 'layout', words: 'first page start' },
  { title: 'Clock', route: 'home', section: 'layout', words: 'clock style time date' },
  { title: 'Unread badges', route: 'home', section: 'layout', words: 'notification access count dots' },
  { title: 'App icon style', route: 'home', section: 'icons', words: 'glass original themed vivid tinted' },
  { title: 'Icon size', route: 'home', section: 'icons', words: 'big small' },
  { title: 'Icon spacing', route: 'home', section: 'icons', words: 'gap padding' },
  { title: 'App screen opens on', route: 'home', section: 'library', words: 'app library all apps groups drawer chips' },
  { title: 'Widget look', route: 'home', section: 'widgets', words: 'soft dark light clear glass text readable' },
  { title: 'Place the widgets', route: 'home', section: 'widgets', words: 'top middle bottom position placement align' },
  { title: 'Auto height', route: 'home', section: 'widgets', words: 'size tall short length widget' },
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
