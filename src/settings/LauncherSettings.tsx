import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { LauncherKit } from '../../modules/launcher-kit';
import { setVibration } from '../design/feel';
import { setPace } from '../design/pace';
import { setAppFont } from '../design/systemFont';
import { noted } from '../support/errorLog';
import { HOME_DEFAULTS, readHomeOptions, type HomeOptions } from './homeOptions';
import { readThemeId, type ThemeId } from './themes';

/** What the launcher remembers: the Home screen choices and what has been seen. */
export type LauncherSettings = HomeOptions & {
  /** The one-tap theme in use. */
  theme: ThemeId;
  /** Hide the "Swipe up for apps" hint once the user has swiped up. */
  swipeHintSeen: boolean;
  /** "Not allowed" on the card that asks to be the home app. */
  homeCardDismissed: boolean;
};

const DEFAULTS: LauncherSettings = { ...HOME_DEFAULTS, theme: 'original', swipeHintSeen: false, homeCardDismissed: false };

const STORAGE_KEY = 'launcherSettings';
/** Everything a person had chosen before version 13 took the choices away, so nothing of it is lost. */
const OLD_CHOICES_KEY = 'launcherSettingsBefore13';
/** 13: the choices about colours, wallpaper, theme, layout and widgets are gone. */
const SETTINGS_VERSION = 13;

function save(settings: LauncherSettings) {
  LauncherKit?.setSetting(STORAGE_KEY, JSON.stringify({ ...settings, version: SETTINGS_VERSION, systemIcons: true }));
}

function load(): LauncherSettings {
  try {
    const raw = LauncherKit?.getSetting(STORAGE_KEY);
    if (!raw) {
      save(DEFAULTS);
      return DEFAULTS;
    }
    const saved = JSON.parse(raw);
    const old = (saved.version ?? 1) < SETTINGS_VERSION;
    const result: LauncherSettings = {
      // Before version 13 some names meant other things: start those from the defaults.
      ...(old ? HOME_DEFAULTS : readHomeOptions(saved)),
      theme: readThemeId(saved.theme),
      swipeHintSeen: saved.swipeHintSeen === true,
      homeCardDismissed: saved.homeCardDismissed === true,
    };
    if (old) LauncherKit?.setSetting(OLD_CHOICES_KEY, raw);
    // The launcher's own icon pictures are gone: every icon shows as the phone draws it. Switched once; a shape
    // chosen afterwards stays.
    const reshape = !saved.systemIcons && result.iconShape !== 'system';
    if (reshape) result.iconShape = 'system';
    if (old || reshape) save(result);
    return result;
  } catch (e) {
    noted('LauncherSettings')(e);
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
  useEffect(() => setAppFont(settings.font), [settings.font]);
  useEffect(() => setPace(settings.movement), [settings.movement]);
  useEffect(() => setVibration(settings.vibration), [settings.vibration]);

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
