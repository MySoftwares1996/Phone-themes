import { NO_TURNS, readTurns, type Turns } from '../wallpaper/turns';
import { readChoice } from '../wallpaper/wallpapers';

/** The choices under Settings → Home screen, and what each one means on screen. */
export const DRAWER_VIEWS = ['all', 'library'] as const;
export const GRID_COLUMNS = [4, 5, 6] as const;
/** Apps in each row of an opened App Library group. */
export const GROUP_COLUMNS = [3, 4, 5] as const;
export const GRID_ROWS = [4, 5, 6] as const;
export const ICON_SHAPES = ['system', 'circle', 'rounded', 'squircle', 'square'] as const;
export const ICON_SIZES = ['small', 'medium', 'large'] as const;
export const WIDGET_STYLES = ['glass', 'solid', 'clear'] as const;
export const FONT_CHOICES = ['phone', 'narrow', 'classic', 'typewriter', 'casual'] as const;
/** The most that may show through the panels, so their words stay readable. */
export const PANEL_CLEAR_MAX = 0.5;
/** How much the home screen is blurred behind Control Center and Notifications. */
export const PANEL_BLURS = ['light', 'medium', 'strong'] as const;
/** How fast everything moves. */
export const MOVEMENTS = ['softest', 'soft', 'quick'] as const;
/** How an app comes: it grows out of its icon, is uncovered from there, or as the phone itself does it. */
export const APP_OPENINGS = ['icon', 'reveal', 'phone'] as const;
/** What is felt under the finger. */
export const VIBRATIONS = ['off', 'soft', 'strong'] as const;
/** The icons in the bottom row. */
export const DOCK_SLOTS = 4;
/** The large apps of Easy mode. */
export const EASY_SLOTS = 6;
export const WORK_FROM = [7, 8, 9, 10] as const;
export const WORK_TO = [17, 18, 19, 20] as const;

export type HomeOptions = {
  /** What a swipe up shows: one A to Z list, or apps in groups. */
  drawerView: (typeof DRAWER_VIEWS)[number];
  /** Apps in each row of the list. */
  columns: (typeof GRID_COLUMNS)[number];
  /** Rows that fit on one screen of the list. */
  rows: (typeof GRID_ROWS)[number];
  /** All icons tinted with the phone's theme colour instead of their own colours. */
  themedIcons: boolean;
  /** The search bar above the dock. */
  searchBar: boolean;
  /** Parts of the app that can be switched off altogether. The lock screen has a switch of its own. */
  notificationCenter: boolean;
  controlCenter: boolean;
  appDrawer: boolean;
  dialer: boolean;
  iconShape: (typeof ICON_SHAPES)[number];
  /** Suggested apps: a box in the app drawer and a row in search. */
  suggestions: boolean;
  /** Swipe up and hold opens the recent apps screen. */
  recentApps: boolean;
  /** Show the launcher's recent apps in place of the phone's own screen. */
  replaceRecents: boolean;
  iconSize: (typeof ICON_SIZES)[number];
  /** Behind the home screen: a choice from `wallpaper/wallpapers`, 'photo' for the photo below, or '' for the theme's own. */
  wallpaper: string;
  /** The wallpapers that take turns while `wallpaper` is 'several'; kept while it is not. */
  several: Turns;
  /** The home screen's picture is the phone's own wallpaper too. */
  phoneWallpaper: boolean;
  /** Another wallpaper and a greeting on festival days. */
  festivals: boolean;
  /** The photo last chosen for the home screen ('' for none): its file on the phone. It stays when another wallpaper is up. */
  photo: string;
  /** The second home screen shows by itself in work hours. */
  workScreen: boolean;
  workFrom: (typeof WORK_FROM)[number];
  workTo: (typeof WORK_TO)[number];
  groupColumns: (typeof GROUP_COLUMNS)[number];
  workSaturday: boolean;
  /** The bottom row's apps chosen by hand, in order; '' keeps the phone's own app for that place. */
  dock: string[];
  /** Apps kept out of the app drawer, search and suggestions. They stay installed. */
  hidden: string[];
  /** They are in a folder of their own at the end of the app drawer, which asks for the fingerprint. */
  hiddenFolder: boolean;
  /** Two taps on an empty place of the home screen lock the phone. */
  doubleTapLock: boolean;
  /** A home screen with a few large apps and people to call, in place of the widgets and the bottom row. */
  easyMode: boolean;
  /** Its apps chosen by hand, in order; '' keeps the usual one for that place. */
  easyApps: string[];
  /** A card with the music comes up as earphones connect. */
  earCard: boolean;
  widgetStyle: (typeof WIDGET_STYLES)[number];
  /** How dark a glass widget is: 0 clear to 1 solid. */
  widgetShade: number;
  /** How much shows through Control Center and Notifications: 0 (as made) to PANEL_CLEAR_MAX. */
  panelClear: number;
  panelBlur: (typeof PANEL_BLURS)[number];
  font: (typeof FONT_CHOICES)[number];
  /** A tap on a contact or a recent call asks first, so a brush of the screen calls nobody. */
  askBeforeCalling: boolean;
  movement: (typeof MOVEMENTS)[number];
  appsOpen: (typeof APP_OPENINGS)[number];
  vibration: (typeof VIBRATIONS)[number];
};

export const HOME_DEFAULTS: HomeOptions = {
  drawerView: 'library',
  columns: 5,
  groupColumns: 3,
  rows: 6,
  themedIcons: false,
  searchBar: true,
  notificationCenter: true,
  controlCenter: true,
  appDrawer: true,
  dialer: true,
  iconShape: 'system',
  suggestions: false,
  recentApps: true,
  replaceRecents: false,
  iconSize: 'medium',
  wallpaper: '',
  several: NO_TURNS,
  phoneWallpaper: true,
  festivals: true,
  photo: '',
  workScreen: false,
  workFrom: 9,
  workTo: 18,
  workSaturday: false,
  dock: [],
  hidden: [],
  hiddenFolder: true,
  doubleTapLock: false,
  easyMode: false,
  easyApps: [],
  earCard: true,
  widgetStyle: 'glass',
  widgetShade: 0.46,
  panelClear: 0,
  panelBlur: 'medium',
  font: 'phone',
  askBeforeCalling: true,
  movement: 'soft',
  appsOpen: 'icon',
  vibration: 'soft',
};

/** How round each shape's corners are, as a share of the icon's size (0.5 is a circle).
 * "system" leaves every icon as the phone draws it; its number only shapes old square icons and tiles. */
export const CORNER: Record<HomeOptions['iconShape'], number> = { system: 0.22, circle: 0.5, rounded: 0.32, squircle: 0.22, square: 0.06 };
/** Icon sizes in dp. */
export const ICON_DP: Record<HomeOptions['iconSize'], number> = { small: 48, medium: 56, large: 64 };

/** The saved choices, each one replaced by its default when it is missing or not one of the choices. */
export function readHomeOptions(saved: Record<string, unknown>): HomeOptions {
  const one = <T,>(value: unknown, options: readonly T[], fallback: T) => (options.includes(value as T) ? (value as T) : fallback);
  const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);
  const d = HOME_DEFAULTS;
  const several = readTurns(saved.several);
  return {
    drawerView: one(saved.drawerView, DRAWER_VIEWS, d.drawerView),
    columns: one(saved.columns, GRID_COLUMNS, d.columns),
    groupColumns: one(saved.groupColumns, GROUP_COLUMNS, d.groupColumns),
    rows: one(saved.rows, GRID_ROWS, d.rows),
    themedIcons: flag(saved.themedIcons, d.themedIcons),
    searchBar: flag(saved.searchBar, d.searchBar),
    notificationCenter: flag(saved.notificationCenter, d.notificationCenter),
    controlCenter: flag(saved.controlCenter, d.controlCenter),
    appDrawer: flag(saved.appDrawer, d.appDrawer),
    dialer: flag(saved.dialer, d.dialer),
    iconShape: one(saved.iconShape, ICON_SHAPES, d.iconShape),
    suggestions: flag(saved.suggestions, d.suggestions),
    recentApps: flag(saved.recentApps, d.recentApps),
    replaceRecents: flag(saved.replaceRecents, d.replaceRecents),
    iconSize: one(saved.iconSize, ICON_SIZES, d.iconSize),
    // Saved before there were wallpapers: a photo, when there was one, was what showed.
    wallpaper: typeof saved.photo === 'string' && saved.photo && (saved.wallpaper === 'photo' || saved.wallpaper === undefined) ? 'photo' : saved.wallpaper === 'several' && several.ids.length ? 'several' : (readChoice(saved.wallpaper) ?? d.wallpaper),
    several,
    phoneWallpaper: flag(saved.phoneWallpaper, d.phoneWallpaper),
    festivals: flag(saved.festivals, d.festivals),
    photo: typeof saved.photo === 'string' ? saved.photo : d.photo,
    workScreen: flag(saved.workScreen, d.workScreen),
    workFrom: one(saved.workFrom, WORK_FROM, d.workFrom),
    workTo: one(saved.workTo, WORK_TO, d.workTo),
    workSaturday: flag(saved.workSaturday, d.workSaturday),
    dock: Array.isArray(saved.dock) ? saved.dock.slice(0, DOCK_SLOTS).map((p) => (typeof p === 'string' ? p : '')) : d.dock,
    hidden: Array.isArray(saved.hidden) ? saved.hidden.filter((p): p is string => typeof p === 'string') : d.hidden,
    hiddenFolder: flag(saved.hiddenFolder, d.hiddenFolder),
    doubleTapLock: flag(saved.doubleTapLock, d.doubleTapLock),
    easyMode: flag(saved.easyMode, d.easyMode),
    easyApps: Array.isArray(saved.easyApps) ? saved.easyApps.slice(0, EASY_SLOTS).map((p) => (typeof p === 'string' ? p : '')) : d.easyApps,
    earCard: flag(saved.earCard, d.earCard),
    widgetStyle: one(saved.widgetStyle, WIDGET_STYLES, d.widgetStyle),
    widgetShade: typeof saved.widgetShade === 'number' && saved.widgetShade >= 0 && saved.widgetShade <= 1 ? saved.widgetShade : d.widgetShade,
    panelClear: typeof saved.panelClear === 'number' && saved.panelClear >= 0 && saved.panelClear <= PANEL_CLEAR_MAX ? saved.panelClear : d.panelClear,
    panelBlur: one(saved.panelBlur, PANEL_BLURS, d.panelBlur),
    font: one(saved.font, FONT_CHOICES, d.font),
    askBeforeCalling: flag(saved.askBeforeCalling, d.askBeforeCalling),
    movement: one(saved.movement, MOVEMENTS, d.movement),
    appsOpen: one(saved.appsOpen, APP_OPENINGS, d.appsOpen),
    vibration: one(saved.vibration, VIBRATIONS, d.vibration),
  };
}
