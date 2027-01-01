import { createContext, useContext } from 'react';

/** Every page of Settings under the first one. */
export type SettingsPage =
  | 'theme' | 'wallpaper' | 'themes' | 'movement'
  | 'home' | 'dock' | 'dockApp' | 'drawer' | 'hidden' | 'recents' | 'work' | 'easy' | 'easyApp' | 'night'
  | 'widgets' | 'money'
  | 'statusBar' | 'barRoom' | 'pill' | 'pillApps'
  | 'lock' | 'lockNotes' | 'emergency'
  | 'alerts' | 'words' | 'blocked' | 'history' | 'entry' | 'stats' | 'rules' | 'rule' | 'historyOptions' | 'reminders' | 'reminder'
  | 'control' | 'buttons'
  | 'focus' | 'focusMode' | 'screenTime' | 'limitApps'
  | 'dialer' | 'dialCalls' | 'dialVoice' | 'dialRecordings' | 'dialBlocked' | 'dialClean' | 'dialLook' | 'dialAbout'
  | 'charging' | 'keyboard' | 'shorts' | 'short' | 'messages'
  | 'check' | 'save' | 'about';

type Pages = {
  /** Opens a page over the one in front; `at` says which one of its kind (a place in the dock, a reminder). */
  open: (page: SettingsPage, at?: number) => void;
  /** Back to the page before. */
  close: () => void;
};
export const PagesContext = createContext<Pages>({ open: () => {}, close: () => {} });
export const useOpenPage = () => useContext(PagesContext).open;
export const useClosePage = () => useContext(PagesContext).close;
