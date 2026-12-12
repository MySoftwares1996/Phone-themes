import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

import { LauncherKit, type IconStyle } from '../../modules/launcher-kit';

export type HomeLayout = 'drawer' | 'standard';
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

export type LauncherSettings = {
  /** drawer: clean home screen, apps in an "All apps" drawer. standard: all apps on home pages. */
  layout: HomeLayout;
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
  /** "Not now" on the home card that sets up the top-edge takeover. */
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

export const COLUMN_OPTIONS = [3, 4, 5, 6];
export const ROW_OPTIONS = [4, 5, 6, 7];

const DEFAULTS: LauncherSettings = {
  layout: 'standard',
  columns: 4,
  rows: 5,
  iconStyle: 'glass',
  swipeHintSeen: false,
  topEdgeCardDismissed: false,
  homeWallpaper: 'default',
  lockWallpaper: 'same',
  homePhoto: '',
  lockPhoto: '',
  iconSize: 'medium',
  iconSpacing: 'normal',
};

const STORAGE_KEY = 'launcherSettings';
/** Bump to re-apply new defaults once to settings saved by older versions. */
const SETTINGS_VERSION = 2;

function load(): LauncherSettings {
  try {
    const raw = LauncherKit?.getSetting(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const { themedIcons, version, ...saved } = JSON.parse(raw);
    // Earlier versions stored an on/off switch; "off" meant original icons.
    const migrated = themedIcons === false && !saved.iconStyle ? { iconStyle: 'original' as const } : {};
    // Version 2 made glass icons the default for everyone.
    const glass = (version ?? 1) < 2 ? { iconStyle: 'glass' as const } : {};
    return { ...DEFAULTS, ...saved, ...migrated, ...glass };
  } catch {
    return DEFAULTS;
  }
}

type ContextValue = {
  settings: LauncherSettings;
  update: (patch: Partial<LauncherSettings>) => void;
};

const SettingsContext = createContext<ContextValue>({ settings: DEFAULTS, update: () => {} });

export function LauncherSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(load);

  const update = useCallback((patch: Partial<LauncherSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      LauncherKit?.setSetting(STORAGE_KEY, JSON.stringify({ ...next, version: SETTINGS_VERSION }));
      return next;
    });
  }, []);

  return <SettingsContext.Provider value={{ settings, update }}>{children}</SettingsContext.Provider>;
}

export function useLauncherSettings() {
  return useContext(SettingsContext);
}
