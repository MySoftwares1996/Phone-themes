import type { ReactNode } from 'react';

import { LauncherKit } from '../../../modules/launcher-kit';
import { hasDialer } from '../../dialer/native';
import { hasFocus } from '../../focus';
import { hasNight } from '../../night';
import { hasScreenTime } from '../../screenTime';
import { controlCenter } from '../../controlcenter/native';
import { Keyboard } from '../../keyboard';
import { hasMessages } from '../../messages/native';
import { canLock } from '../../doubleTap';
import { LightOrDark } from './FirstPage';
import { useOpenPage, type SettingsPage } from './nav';
import { BankSwitch } from './service';
import { Card, Footer, Row, TINTS, type IconName } from './ui';

type Needs = 'lock' | 'control' | 'charging' | 'statusBar' | 'appsOpen' | 'screenSpeed' | 'batterySize' | 'bluetoothBattery' | 'blackBar' | 'barRoom' | 'canLock' | 'night' | 'keyboard' | 'messages' | 'focus' | 'screenTime' | 'extras' | 'shorts' | 'dialer';
export type OwnSetting = {
  title: string;
  /** Other words a person might type for it. */
  words: string;
  page: SettingsPage;
  icon: IconName;
  tint: string;
  /** Where it is, when its name alone does not say. */
  where?: string;
  needs?: Needs;
};
/** A choice made on the first page itself: found, it is shown as it is there. */
type Here = { title: string; words: string; here: () => ReactNode; needs?: Needs };

const THEME = 'Themes';
const DIALER = 'Dialer';
const HOME = 'Home screen';
const LOCK = 'Lock screen';
const NOTES = 'Notification Center';
const CONTROL = 'Control Center';
const BAR = 'iPhone status bar';
const MOVEMENT = 'Movement and touch';

/** What Settings holds and the words a person might type for it. */
const ENTRIES: (OwnSetting | Here)[] = [
  { title: 'Wallpaper', words: 'background photo picture day night festival phone colours colors several multiple change slideshow', page: 'wallpaper', icon: 'image', tint: TINTS.cyan, where: THEME },
  { title: 'Themes', words: 'theme settings look screens', page: 'theme', icon: 'color-palette', tint: TINTS.purple },
  { title: 'Live weather', words: 'rain clouds sun snow stars animated wallpaper moving', page: 'wallpaper', icon: 'rainy', tint: TINTS.cyan, where: 'Wallpaper' },
  { title: 'Ready themes', words: 'colours colors style look one tap', page: 'themes', icon: 'color-palette', tint: TINTS.purple, where: THEME },
  { title: 'Light or dark', words: 'appearance mode automatic', here: () => <LightOrDark /> },
  { title: 'Movement and touch', words: 'animation smooth soft slow fast speed quick', page: 'movement', icon: 'sparkles', tint: TINTS.pink, where: THEME },
  { title: 'Vibration', words: 'haptic feel tick feedback', page: 'movement', icon: 'radio', tint: TINTS.orange, where: MOVEMENT },
  { title: 'Apps open', words: 'animation icon opening start', page: 'movement', icon: 'expand', tint: TINTS.blue, where: MOVEMENT, needs: 'appsOpen' },
  { title: 'Highest screen speed', words: '120 hz refresh rate smooth', page: 'movement', icon: 'speedometer', tint: TINTS.green, where: MOVEMENT, needs: 'screenSpeed' },
  { title: 'Home screen', words: 'icons shape size colour color font', page: 'home', icon: 'home', tint: TINTS.blue, where: THEME },
  { title: 'Bottom icons', words: 'dock apps', page: 'dock', icon: 'ellipsis-horizontal', tint: TINTS.green, where: HOME },
  { title: 'Search bar', words: 'button', page: 'home', icon: 'search', tint: TINTS.grey, where: HOME },
  { title: 'One-hand pull', words: 'reach thumb one hand down reachability top icons', page: 'home', icon: 'hand-left', tint: TINTS.teal, where: HOME },
  { title: 'Double tap to lock', words: 'sleep off twice', page: 'home', icon: 'lock-closed', tint: TINTS.dark, where: HOME, needs: 'canLock' },
  { title: 'App drawer', words: 'library all apps grid rows columns suggested suggestions', page: 'drawer', icon: 'apps', tint: TINTS.cyan, where: HOME },
  { title: 'Hidden apps', words: 'hide secret folder fingerprint lock', page: 'hidden', icon: 'eye-off', tint: TINTS.dark, where: 'App drawer' },
  { title: 'Recent apps', words: 'recents switcher lock hide content close all', page: 'recents', icon: 'copy', tint: TINTS.violet, where: HOME },
  { title: 'Easy mode', words: 'simple big large icons words parents elders seniors', page: 'easy', icon: 'happy', tint: TINTS.green, where: HOME },
  { title: 'Earphones card', words: 'bluetooth headphones earbuds music connect', page: 'home', icon: 'headset', tint: TINTS.blue, where: HOME, needs: 'control' },
  { title: 'Night routine', words: 'sleep bedtime do not disturb dim dark wake up', page: 'night', icon: 'moon', tint: TINTS.violet, where: HOME, needs: 'night' },
  { title: 'Work screen', words: 'office hours saturday', page: 'work', icon: 'briefcase', tint: TINTS.teal, where: HOME },
  { title: 'Widgets', words: 'add glass style dark photos', page: 'widgets', icon: 'grid', tint: TINTS.orange, where: THEME },
  { title: 'Widget stack', words: 'smart stack several swipe right one first', page: 'widgets', icon: 'layers', tint: TINTS.violet, where: 'Widgets' },
  { title: 'Money card', words: 'bank spent spending expense budget limit rupees upi payments widget', page: 'money', icon: 'wallet', tint: TINTS.green, where: 'Widgets', needs: 'messages' },
  { title: 'Lock screen', words: 'clock font face date hindi telugu glass neon colour color wallpaper shuffle torch camera customize', page: 'lock', icon: 'lock-closed', tint: TINTS.violet, where: THEME, needs: 'lock' },
  { title: 'Clock style', words: 'font face large time customize', page: 'lock', icon: 'time', tint: TINTS.dark, where: LOCK, needs: 'lock' },
  { title: 'Clock colour', words: 'color time customize', page: 'lock', icon: 'color-palette', tint: TINTS.orange, where: LOCK, needs: 'lock' },
  { title: 'Lock screen notifications', words: 'privacy hide words music player', page: 'lockNotes', icon: 'notifications', tint: TINTS.red, where: LOCK, needs: 'lock' },
  { title: 'Emergency card', words: 'sos blood contact', page: 'emergency', icon: 'medkit', tint: TINTS.red, where: LOCK, needs: 'lock' },
  { title: BAR, words: 'time battery signal wifi top size small large customize', page: 'statusBar', icon: 'battery-half', tint: TINTS.dark, where: THEME, needs: 'statusBar' },
  { title: 'Behind the bar', words: 'wallpaper photo see-through transparent colour color strip top status bar app drawer settings match', page: 'statusBar', icon: 'image', tint: TINTS.blue, where: BAR, needs: 'statusBar' },
  { title: 'Status bar background', words: 'black dark see-through transparent colour color fixed top bar', page: 'statusBar', icon: 'contrast', tint: TINTS.dark, where: BAR, needs: 'blackBar' },
  { title: 'Battery percentage', words: '% percent number inside outside beside', page: 'statusBar', icon: 'battery-half', tint: TINTS.green, where: BAR, needs: 'statusBar' },
  { title: 'Battery size', words: 'small normal large big bigger icon', page: 'statusBar', icon: 'battery-full', tint: TINTS.green, where: BAR, needs: 'batterySize' },
  { title: 'Internet speed', words: 'kb/s network data wi-fi wifi', page: 'statusBar', icon: 'speedometer', tint: TINTS.blue, where: BAR, needs: 'statusBar' },
  { title: 'Bluetooth battery', words: 'earbuds headphones watch connected device percent', page: 'statusBar', icon: 'bluetooth', tint: TINTS.blue, where: BAR, needs: 'bluetoothBattery' },
  { title: 'Empty space', words: 'status bar automatic free room fill weather alarm missed call event data steps storage rain hot internet', page: 'barRoom', icon: 'sparkles', tint: TINTS.violet, where: BAR, needs: 'barRoom' },
  { title: 'Black pill', words: 'dynamic island camera timer music live edge length customize', page: 'pill', icon: 'ellipse', tint: TINTS.dark, where: BAR, needs: 'statusBar' },
  { title: 'Apps in the pill', words: 'hide block show dynamic island', page: 'pillApps', icon: 'apps', tint: TINTS.cyan, where: 'Black pill', needs: 'statusBar' },
  { title: 'Notification Center', words: 'stack group swipe top down clear button', page: 'alerts', icon: 'notifications', tint: TINTS.red, where: THEME, needs: 'control' },
  { title: 'Hide message words', words: 'private privacy', page: 'words', icon: 'eye-off', tint: TINTS.dark, where: NOTES, needs: 'control' },
  { title: 'Blocked apps', words: 'muted mute block', page: 'blocked', icon: 'remove-circle', tint: TINTS.red, where: NOTES, needs: 'control' },
  { title: 'Notification history', words: 'past old notifications', page: 'history', icon: 'time', tint: TINTS.violet, where: NOTES, needs: 'control' },
  { title: 'Notification icons', words: 'status bar glass capsule stacked count number how many', page: 'statusBar', icon: 'notifications', tint: TINTS.red, where: BAR, needs: 'statusBar' },
  { title: 'Reminders', words: 'remind reminder alarm', page: 'reminders', icon: 'alarm', tint: TINTS.blue, where: NOTES, needs: 'control' },
  { title: 'Control Center', words: 'quick settings swipe top blur glass see-through transparent', page: 'control', icon: 'options', tint: TINTS.grey, where: THEME, needs: 'control' },
  { title: 'Control Center buttons', words: 'switches tiles shortcuts', page: 'buttons', icon: 'grid', tint: TINTS.blue, where: CONTROL, needs: 'control' },
  { title: 'Dialer', words: 'phone calls call ask before calling built-in default', page: 'dialer', icon: 'call', tint: TINTS.green },
  { title: 'Calls', words: 'sim spam promotional community silence unknown callers quiet time focus flip flash led announce slide to answer buttons missed summary ringing', page: 'dialCalls', icon: 'call', tint: TINTS.green, where: DIALER, needs: 'dialer' },
  { title: 'Voice clarity', words: 'volte hd voice earpiece bluetooth noise call sound', page: 'dialVoice', icon: 'mic', tint: TINTS.teal, where: DIALER, needs: 'dialer' },
  { title: 'Recordings', words: 'call record recorder delete keep', page: 'dialRecordings', icon: 'recording', tint: TINTS.red, where: DIALER, needs: 'dialer' },
  { title: 'Blocked numbers', words: 'block unblock caller number', page: 'dialBlocked', icon: 'ban', tint: TINTS.violet, where: DIALER, needs: 'dialer' },
  { title: 'Clean up contacts', words: 'duplicate merge twice names', page: 'dialClean', icon: 'people', tint: TINTS.teal, where: DIALER, needs: 'dialer' },
  { title: 'Display and sounds', words: 'dial tones keypad vibrate larger buttons lock dialer dark light', page: 'dialLook', icon: 'sunny', tint: TINTS.orange, where: DIALER, needs: 'dialer' },
  { title: 'Backup and help', words: 'export call history csv restore settings activity log licences', page: 'dialAbout', icon: 'information-circle', tint: TINTS.grey, where: DIALER, needs: 'dialer' },
  { title: 'Messages', words: 'sms text mms chat otp codes default sim delivered unknown senders', page: 'messages', icon: 'chatbubble', tint: TINTS.green, needs: 'messages' },
  { title: 'Keyboard', words: 'typing keys telugu hindi english emoji language autocorrect suggestions slide swipe voice', page: 'keyboard', icon: 'keypad', tint: TINTS.blue, needs: 'keyboard' },
  { title: 'Short words', words: 'text replacement shortcut address email upi copied clipboard paste', page: 'shorts', icon: 'text', tint: TINTS.blue, where: 'Keyboard', needs: 'shorts' },
  { title: 'Focus', words: 'work driving sleep personal do not disturb dnd silent quiet mode calls', page: 'focus', icon: 'moon', tint: TINTS.violet, where: THEME, needs: 'focus' },
  { title: 'Screen time', words: 'app usage limit daily hours wellbeing', page: 'screenTime', icon: 'hourglass', tint: TINTS.orange, where: THEME, needs: 'screenTime' },
  { title: 'Tap the back', words: 'back tap double knock screenshot torch gesture', page: 'movement', icon: 'phone-portrait', tint: TINTS.teal, where: 'Movement and touch', needs: 'extras' },
  { title: 'Charging', words: 'charge animation battery plug 80% remind', page: 'charging', icon: 'flash', tint: TINTS.yellow, where: THEME, needs: 'charging' },
  { title: 'Charging clock', words: 'standby stand by sideways night landscape bedside', page: 'charging', icon: 'time', tint: TINTS.dark, where: 'Charging', needs: 'extras' },
  { title: 'Bank mode', words: 'banking accessibility security', here: () => <BankSwitch />, needs: 'lock' },
  { title: 'Phone check', words: 'permissions battery default accessibility access setup fix', page: 'check', icon: 'checkmark-circle', tint: TINTS.green },
  { title: 'Backup and Restore', words: 'backup restore save copy export import whole app', page: 'save', icon: 'save', tint: TINTS.blue },
  { title: 'About and updates', words: 'version update restart report problem crash', page: 'about', icon: 'information-circle', tint: TINTS.grey },
];

/** What this phone and build have; what is not there is not offered. */
type Has = Partial<Record<Needs, boolean>>;

/** The entries whose name or words hold every word typed: by their name first. */
export function findSettings(query: string, has: Has = {}) {
  const typed = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!typed.length) return [];
  const holds = (text: string) => typed.every((w) => text.toLowerCase().includes(w));
  const found = ENTRIES.filter((e) => (!e.needs || has[e.needs] !== false) && holds(`${e.title} ${e.words}`));
  return [...found.filter((e) => holds(e.title)), ...found.filter((e) => !holds(e.title))];
}

const here = (): Has => ({
  lock: !!LauncherKit?.supportsLockScreen?.(),
  control: !!controlCenter,
  charging: !!LauncherKit?.supportsChargingAnimation?.(),
  statusBar: !!LauncherKit?.statusBarHeight,
  appsOpen: !!LauncherKit?.openAppFrom,
  screenSpeed: !!LauncherKit?.applyScreenSpeed,
  batterySize: !!LauncherKit?.supportsBatterySize?.(),
  bluetoothBattery: !!LauncherKit?.supportsBluetoothBattery?.(),
  blackBar: !!LauncherKit?.supportsBlackBar?.(),
  barRoom: !!LauncherKit?.supportsBarRoom?.(),
  canLock: canLock(),
  night: hasNight(),
  focus: hasFocus(),
  screenTime: hasScreenTime(),
  extras: !!LauncherKit?.extrasChanged,
  shorts: !!Keyboard?.hasClips?.(),
  keyboard: !!Keyboard,
  messages: hasMessages,
  dialer: hasDialer,
});

/** The pages of this app that this phone and build have, for the home screen's Search. */
export function ownSettings(): OwnSetting[] {
  const has = here();
  return ENTRIES.filter((e): e is OwnSetting => 'page' in e && (!e.needs || has[e.needs] !== false));
}

export function SettingsFound({ query }: { query: string }) {
  const open = useOpenPage();
  const found = findSettings(query, here());
  if (!found.length) return <Footer>Nothing found. Try another word.</Footer>;
  return (
    <Card icons>
      {found.map((e) => ('here' in e ? <Found key={e.title}>{e.here()}</Found> : <Row key={e.title} title={e.title} subtitle={e.where} icon={e.icon} tint={e.tint} onPress={() => open(e.page)} chevron />))}
    </Card>
  );
}

const Found = ({ children }: { children: ReactNode }) => children;
