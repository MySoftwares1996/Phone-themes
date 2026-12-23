import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

import { LauncherKit } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';
import { retireNativePanels } from '../systemPanels';

/** How the app screen shows the apps: one A–Z grid, or the App Library's groups. */
export type DrawerStyle = 'all' | 'groups';

/** What the launcher remembers. There is nothing to set up: looks and layout are fixed (design/tokens, theme/themes). */
export type LauncherSettings = {
  /** The last chip picked at the top of the app screen. */
  drawerStyle: DrawerStyle;
  /** Hide the "Swipe up for apps" hint once the user has swiped up. */
  swipeHintSeen: boolean;
  /** "Not allowed" on the card that asks to be the home app. */
  homeCardDismissed: boolean;
};

const DEFAULTS: LauncherSettings = { drawerStyle: 'groups', swipeHintSeen: false, homeCardDismissed: false };

const STORAGE_KEY = 'launcherSettings';
/** Everything a person had chosen before version 13 took the choices away, so nothing of it is lost. */
const OLD_CHOICES_KEY = 'launcherSettingsBefore13';
/** 13: the choices about colours, wallpaper, theme, layout, icons and widgets are gone. */
const SETTINGS_VERSION = 13;

function save(settings: LauncherSettings) {
  LauncherKit?.setSetting(STORAGE_KEY, JSON.stringify({ ...settings, version: SETTINGS_VERSION }));
}

function load(): LauncherSettings {
  try {
    const raw = LauncherKit?.getSetting(STORAGE_KEY);
    if (!raw) {
      save(DEFAULTS);
      return DEFAULTS;
    }
    const saved = JSON.parse(raw);
    const version = saved.version ?? 1;
    const result: LauncherSettings = {
      // Before version 11 the app screen had other choices: it opens on the App Library, once.
      drawerStyle: version >= 11 && saved.drawerStyle === 'all' ? 'all' : 'groups',
      swipeHintSeen: saved.swipeHintSeen === true,
      homeCardDismissed: saved.homeCardDismissed === true,
    };
    if (version < SETTINGS_VERSION) {
      LauncherKit?.setSetting(OLD_CHOICES_KEY, raw);
      save(result);
    }
    return result;
  } catch (e) {
    noted('LauncherSettings')(e);
    return DEFAULTS;
  }
}

/** Reads what is saved, and switches off what an installed app build still has of the parts that are gone. */
function loadAndRetire() {
  // The theme's own lock screen: the native screen reads this switch.
  try {
    if (LauncherKit?.getSetting('lockScreen') !== 'off') LauncherKit?.setSetting('lockScreen', 'off');
  } catch {
    // older build
  }
  retireNativePanels();
  return load();
}

type ContextValue = {
  settings: LauncherSettings;
  update: (patch: Partial<LauncherSettings>) => void;
};

const SettingsContext = createContext<ContextValue>({ settings: DEFAULTS, update: () => {} });

export function LauncherSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(loadAndRetire);

  const update = useCallback((patch: Partial<LauncherSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      save(next);
      return next;
    });
  }, []);

  return <SettingsContext.Provider value={{ settings, update }}>{children}</SettingsContext.Provider>;
}

export function useLauncherSettings() {
  return useContext(SettingsContext);
}
