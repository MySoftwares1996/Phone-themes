import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

import { LauncherKit, type IconStyle } from '../../modules/launcher-kit';

export type HomeLayout = 'drawer' | 'standard';

export type LauncherSettings = {
  /** drawer: clean home screen, apps in an "All apps" drawer. standard: all apps on home pages. */
  layout: HomeLayout;
  /** Icons per row on the home pages and in the drawer. */
  columns: number;
  /** Rows of icons per home page (standard layout). */
  rows: number;
  /** colorful: real colors in the theme's shape. tinted: one theme color. original: as shipped. */
  iconStyle: IconStyle;
  /** Hide the "Swipe up for all apps" hint once the user has swiped up. */
  swipeHintSeen: boolean;
};

export const COLUMN_OPTIONS = [3, 4, 5, 6];
export const ROW_OPTIONS = [4, 5, 6, 7];

const DEFAULTS: LauncherSettings = {
  layout: 'standard',
  columns: 4,
  rows: 5,
  iconStyle: 'colorful',
  swipeHintSeen: false,
};

const STORAGE_KEY = 'launcherSettings';

function load(): LauncherSettings {
  try {
    const raw = LauncherKit?.getSetting(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const { themedIcons, ...saved } = JSON.parse(raw);
    // Earlier versions stored an on/off switch; "off" meant original icons.
    const migrated = themedIcons === false && !saved.iconStyle ? { iconStyle: 'original' as const } : {};
    return { ...DEFAULTS, ...saved, ...migrated };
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
      LauncherKit?.setSetting(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  return <SettingsContext.Provider value={{ settings, update }}>{children}</SettingsContext.Provider>;
}

export function useLauncherSettings() {
  return useContext(SettingsContext);
}
