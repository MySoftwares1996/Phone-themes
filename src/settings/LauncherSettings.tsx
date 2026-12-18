import { DEFAULT_LOCK, normalizeLock, PIXEL_LOCK_CLOCK, type LockConfig } from '../lockscreen/config';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

import { LauncherKit, type IconStyle } from '../../modules/launcher-kit';
import { setLiveSettings } from '../liveAlerts/liveAlerts';
import { setSchemeChoice, type SchemeChoice } from '../pixel/scheme';

export type HomeLayout = 'drawer' | 'standard';
/** How the app drawer shows the apps: the iPhone-style App Library, one A–Z grid, or coloured groups. */
export type DrawerStyle = 'library' | 'all' | 'groups';
/** Where the glass clock card shows: nowhere, on the home screen pages, or on every screen (also the app drawer). */
export type ClockMode = 'off' | 'home' | 'everywhere';
/** The clock on the home screen: a glass card, or plain text straight on the wallpaper. */
export type ClockStyle = 'card' | 'plain';
export type IconSize = 'small' | 'medium' | 'large';
export type IconSpacing = 'compact' | 'normal' | 'wide';

/** Tile size in dp for each icon size. */
export const ICON_SIZES: Record<IconSize, number> = { small: 48, medium: 56, large: 64 };

/** Space around the icon grid (pad) and between rows in the drawer (gap), in dp. */
export const ICON_SPACING: Record<IconSpacing, { pad: number; gap: number }> = {
  compact: { pad: 4, gap: 8 },
  normal: { pad: 12, gap: 18 },
  wide: { pad: 24, gap: 30 },
};

/** How the Settings screen itself looks. */
export type SettingsStyle = 'glass' | 'classic' | 'material' | 'minimal';
export const SETTINGS_STYLES: SettingsStyle[] = ['glass', 'classic', 'material', 'minimal'];

/** The whole look: Pixel (Material You, the default) or the iPhone-style glass look. */
export type Design = 'pixel' | 'ios';

export type LauncherSettings = {
  /** Pixel (Material You colours from the wallpaper, flat surfaces) or the iPhone-style glass look. */
  design: Design;
  /** Pixel's colours: light or dark with the phone (auto), or always light or dark. */
  pixelColors: SchemeChoice;
  /** Look of this Settings screen: glass cards, classic grouped list, Material tonal cards, or minimal flat list. */
  settingsStyle: SettingsStyle;
  /** The user's choice of where the clock card is shown. */
  clockMode: ClockMode;
  /** How the clock looks. */
  clockStyle: ClockStyle;
  /** Red notification counts on app icons (needs Notification access). */
  badges: boolean;
  /** Show the small handle bars under the status bar (read by the native edge service). */
  edgeHandles: boolean;
  /** Draw an iOS-style status row (clock, Wi-Fi, Bluetooth, battery) in the home-screen panels, in place of Android's own bar. */
  panelStatusBar: boolean;
  /** The same status row on the home screen itself. */
  homeStatusBar: boolean;
  /** The same row over every app (a strip over Android's bar; needs the "swipe from the very top" service). */
  statusEverywhere: boolean;
  /** The theme's own lock screen over Android's when the phone is woken (newer builds; read natively). */
  lockScreen: boolean;
  /** The charging animation when the charger goes in: home screen, other apps (newer builds) and the lock screen. */
  chargeAnimation: boolean;
  /** How the lock screen looks and what it shows (Settings › Lock screen › Customize). */
  lock: LockConfig;
  /** The home page Home (button or gesture bar) returns to: 0 is the widgets page, 1 the first apps page. */
  mainPage: number;
  /** Theme id (see theme/themes): colors, icon shape, clock and wallpaper together. */
  themeId: string;
  /** Slowly moving light on the home wallpaper. */
  liveWallpaper: boolean;
  /** Springy icons, page effects and launch transitions. Off for a calmer, lighter phone. */
  animations: boolean;
  /** drawer: clean home screen, apps in an "All apps" drawer. standard: all apps on home pages. */
  layout: HomeLayout;
  /** How the app drawer shows the apps. */
  drawerStyle: DrawerStyle;
  /** Icons per row on the home pages and in the drawer. */
  columns: number;
  /** Rows of icons per home page (standard layout). */
  rows: number;
  /** glass: clear iOS 26 style glass. colorful: real colors in the theme's shape. tinted: one theme color. original: as shipped. */
  iconStyle: IconStyle;
  /** How big app icons are. */
  iconSize: IconSize;
  /** How much space there is around and between app icons. */
  iconSpacing: IconSpacing;
  /** Hide the "Swipe up for all apps" hint once the user has swiped up. */
  swipeHintSeen: boolean;
  /** "Not allowed" on the card that asks to be the home app. */
  homeCardDismissed: boolean;
  /** "Not allowed" on the card that asks for Display over other apps. */
  overlayCardDismissed: boolean;
  /** "Not allowed" on the home card that sets up the top-edge takeover. */
  topEdgeCardDismissed: boolean;
  /** Wallpaper id on the home screen (see theme/wallpapers). */
  homeWallpaper: string;
  /** Wallpaper id on the lock screen, or "same" to follow the home screen. */
  lockWallpaper: string;
  /** file:// URI of the chosen photo when the home wallpaper is "photo". */
  homePhoto: string;
  /** The same for the lock screen. */
  lockPhoto: string;
};

export const MAIN_PAGE_OPTIONS = [0, 1, 2, 3];
export const COLUMN_OPTIONS = [3, 4, 5, 6];
export const ROW_OPTIONS = [4, 5, 6, 7];

const DEFAULTS: LauncherSettings = {
  design: 'pixel',
  pixelColors: 'auto',
  settingsStyle: 'material',
  clockMode: 'home',
  clockStyle: 'card',
  badges: true,
  edgeHandles: false,
  panelStatusBar: true,
  homeStatusBar: true,
  statusEverywhere: true,
  lockScreen: true,
  chargeAnimation: true,
  lock: DEFAULT_LOCK,
  mainPage: 1,
  themeId: 'simple',
  liveWallpaper: false,
  animations: true,
  layout: 'standard',
  drawerStyle: 'all',
  columns: 4,
  rows: 5,
  iconStyle: 'colorful',
  swipeHintSeen: false,
  topEdgeCardDismissed: false,
  homeCardDismissed: false,
  overlayCardDismissed: false,
  homeWallpaper: 'default',
  lockWallpaper: 'same',
  homePhoto: '',
  lockPhoto: '',
  iconSize: 'medium',
  iconSpacing: 'normal',
};

const STORAGE_KEY = 'launcherSettings';
/** Bump to re-apply new defaults once to settings saved by older versions. */
const SETTINGS_VERSION = 8;

function load(): LauncherSettings {
  try {
    const raw = LauncherKit?.getSetting(STORAGE_KEY);
    if (!raw) {
      // First start: Pixel, so no Live Alert capsule over the status bar (it can be turned on in Settings).
      if (LauncherKit) {
        setLiveSettings({ enabled: false });
        LauncherKit.setSetting(STORAGE_KEY, JSON.stringify({ ...DEFAULTS, version: SETTINGS_VERSION }));
      }
      return DEFAULTS;
    }
    const { themedIcons, version, ...saved } = JSON.parse(raw);
    // Earlier versions stored an on/off switch; "off" meant original icons.
    const migrated = themedIcons === false && !saved.iconStyle ? { iconStyle: 'original' as const } : {};
    // Version 2 made glass icons the default for everyone.
    const glass = (version ?? 1) < 2 ? { iconStyle: 'glass' as const } : {};
    // Version 4: iOS-style motion is on by default, the decorative moving wallpaper light is opt-in.
    const calm = (version ?? 1) < 4 ? { animations: true, liveWallpaper: false } : {};
    // Version 5: Settings looks like the iPhone's (a solid grouped list); the glass look stays one tap away.
    const solid = (version ?? 1) < 5 && (saved.settingsStyle ?? 'glass') === 'glass' ? { settingsStyle: 'classic' as const } : {};
    // Version 6: colourful (Vivid) icons are the default; the grey Glass look is one tap away.
    const vivid = (version ?? 1) < 6 && (saved.iconStyle ?? 'glass') === 'glass' ? { iconStyle: 'colorful' as const } : {};
    // Version 7: the Pixel (Material You) design is the default; the iPhone look stays in Settings › Wallpaper & style.
    const pixel =
      (version ?? 1) < 7
        ? { design: 'pixel' as const, settingsStyle: 'material' as const, ...(saved.drawerStyle === 'groups' ? {} : { drawerStyle: 'all' as const }) }
        : {};
    // Version 8: the iPhone design is gone. Anyone who had switched back to it moves to Pixel, with Pixel's Settings,
    // app list and no Live Alert capsule.
    const noIphone =
      (saved as { design?: string }).design === 'ios'
        ? { design: 'pixel' as const, settingsStyle: 'material' as const, drawerStyle: 'all' as const }
        : {};
    let lock = normalizeLock(saved.lock);
    // …and the lock screen's clock becomes Pixel's: hours above minutes, regular weight (only if never restyled).
    if ((version ?? 1) < 7 && lock.style === 'classic') lock = { ...lock, ...PIXEL_LOCK_CLOCK };
    const result: LauncherSettings = { ...DEFAULTS, ...saved, ...migrated, ...glass, ...calm, ...solid, ...vivid, ...pixel, ...noIphone, lock };
    if ((version ?? 1) < 7 || (saved as { design?: string }).design === 'ios') {
      // Once, on moving to Pixel: no iPhone-style Live Alert "island" over the status bar (Pixel keeps ongoing
      // things in the notification shade). Saved right away, so turning it back on in Settings sticks.
      setLiveSettings({ enabled: false });
      LauncherKit?.setSetting(STORAGE_KEY, JSON.stringify({ ...result, version: SETTINGS_VERSION }));
    }
    return result;
  } catch {
    return DEFAULTS;
  }
}

type ContextValue = {
  settings: LauncherSettings;
  update: (patch: Partial<LauncherSettings>) => void;
};

const SettingsContext = createContext<ContextValue>({ settings: DEFAULTS, update: () => {} });

/** Loads the saved settings and applies the colour scheme they choose. */
function loadAndApply() {
  const s = load();
  setSchemeChoice(s.pixelColors, s.design === 'pixel');
  return s;
}

export function LauncherSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(loadAndApply);

  const update = useCallback((patch: Partial<LauncherSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (patch.design !== undefined || patch.pixelColors !== undefined) setSchemeChoice(next.pixelColors, next.design === 'pixel');
      LauncherKit?.setSetting(STORAGE_KEY, JSON.stringify({ ...next, version: SETTINGS_VERSION }));
      // The native side decides on its own whether to show the lock screen when the screen goes off.
      if (patch.lockScreen !== undefined) LauncherKit?.setSetting('lockScreen', patch.lockScreen ? 'on' : 'off');
      if (patch.chargeAnimation !== undefined) LauncherKit?.setSetting('chargeAnimation', patch.chargeAnimation ? 'on' : 'off');
      return next;
    });
  }, []);

  return <SettingsContext.Provider value={{ settings, update }}>{children}</SettingsContext.Provider>;
}

export function useLauncherSettings() {
  return useContext(SettingsContext);
}
