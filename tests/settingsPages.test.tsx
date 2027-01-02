// Every page of Settings opens from the first one, says what it is, comes back, and saves what is chosen on it.
import { shared as mockFake } from './helpers';
import { openSettings, treeOf, type Tree } from './settingsTree';

// Animations do not run to their end under the test renderer, so a slide finishes at once here.
jest.mock('../src/design/slide', () => ({
  slide: (value: { setValue: (v: number) => void }, to: number, done?: () => void) => {
    value.setValue(to);
    done?.();
  },
}));
const mockCalls: string[] = [];
let mockService = true;
let mockUsage = true;
jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const base: Record<string, unknown> = {
    ...shared.kit,
    getPhoneStatus: () => ({ batteryLevel: 50, charging: false, darkTheme: false }),
    getInstalledAppsAsync: async () => [{ packageName: 'p', label: 'Chat' }, { packageName: 'q', label: 'Notes' }],
    getDefaultAppsAsync: async () => ({ phone: null, messages: null, browser: null, camera: null }),
    getAppIconAsync: async () => '',
    getAppIcon: () => null,
    focusChanged: () => void mockCalls.push('focus'),
    extrasChanged: () => void mockCalls.push('extras'),
    hasUsageAccess: () => mockUsage,
    getScreenTimeAsync: async () => [
      ...[0, 1, 2, 3, 4].map((i) => ({ start: 1000 + i * 864e5, unlocks: 0, apps: [] })),
      { start: 1000 + 5 * 864e5, unlocks: 1, apps: [{ packageName: 'q', ms: 45 * 60_000 }] },
      { start: 1000 + 6 * 864e5, unlocks: 12, apps: [{ packageName: 'p', ms: 65 * 60_000 }, { packageName: 'gone.app', ms: 10_000 }] },
    ],
    supportsLockScreen: () => true,
    supportsChargingAnimation: () => true,
    supportsChargeReminder: () => true,
    supportsBatterySize: () => true,
    supportsBlackBar: () => true,
    supportsBarRoom: () => true,
    statusBarHeight: () => 54,
    setRecentsOverride: () => {},
    isDefaultLauncher: () => true,
    isLockServiceOn: () => mockService,
    openLockServiceSettings: () => void mockCalls.push('service'),
    turnOffLockService: () => {
      mockCalls.push('off');
      mockService = false;
      return true;
    },
    hasNotificationAccess: () => true,
    isIgnoringBatteryOptimizations: () => true,
    getNotifications: () => [],
    getNotificationsVersion: () => 1,
    getBudsBattery: () => -1,
    getNextEventAsync: async () => null,
    getLocationAsync: async () => null,
  };
  return { LauncherKit: new Proxy(base, { get: (t, n: string) => (n in t ? t[n] : () => null) }) };
});
jest.mock('../src/controlcenter/native', () => {
  const saved = new Map<string, unknown>();
  return {
    controlCenter: {
      getState: () => ({
        battery: 80, charging: false, health: null, temperature: null, network: 'wifi', internet: true, wifi: true, bluetooth: false, airplane: false,
        location: true, nfc: null, batterySaver: false, hasTorch: true, torch: false, ringer: 0, dnd: false, canDnd: true, canWrite: true, rotation: false,
        brightness: 0.5, autoBrightness: false, timeout: 30000, volumes: [], storageFree: 1, storageTotal: 2, service: true,
      }),
      getHistoryAsync: async () => [],
      changeHistoryAsync: async () => {},
      reminderAccess: () => ({ notify: true, exact: true }),
    },
    saved,
    readSaved: (k: string) => saved.get(k) ?? null,
    writeSaved: (k: string, v: unknown) => void saved.set(k, v),
    getReminders: async () => [],
  };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaInsetsContext: require('react').createContext(null),
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
    SafeAreaView: (p: object) => <View {...p} />,
  };
});

import { act, create } from 'react-test-renderer';
import { ScrollView, ToastAndroid } from 'react-native';

import { runBackLayer } from '../src/backStack';
import { loadNc } from '../src/controlcenter/NcLook';
import { loadLock, loadScreens } from '../src/lockscreen/config';
import { CHOICES, nameOf } from '../src/wallpaper/tiles';

const saved = (jest.requireMock('../src/controlcenter/native') as { saved: Map<string, unknown> }).saved;
let s: Tree;
beforeEach(async () => {
  mockFake.store.clear();
  saved.clear();
  mockCalls.length = 0;
  mockService = true;
  mockUsage = true;
  s = await openSettings();
});
afterEach(() => s.unmount());
/** The answers of the question on screen. */
const answers = () => s.root.findAll((n) => n.props?.accessibilityRole === 'radio' && typeof n.type === 'string').map((n) => n.props.accessibilityLabel);
const settings = () => JSON.parse(mockFake.store.get('launcherSettings') ?? '{}');

/** Every page there is, by the rows that lead to it, and the name at its top. */
const PAGES: [string[], string][] = [
  [['Themes', 'Wallpaper'], 'Wallpaper'],
  [['Themes', 'Ready themes'], 'Ready themes'],
  [['Themes', 'Home screen'], 'Home screen'],
  [['Themes', 'Home screen', 'Bottom icons'], 'Bottom icons'],
  [['Themes', 'Home screen', 'Bottom icons', 'Second icon'], 'Second icon'],
  [['Themes', 'Home screen', 'App drawer'], 'App drawer'],
  [['Themes', 'Home screen', 'App drawer', 'Hidden apps'], 'Hidden apps'],
  [['Themes', 'Home screen', 'Recent apps'], 'Recent apps'],
  [['Themes', 'Home screen', 'Work screen'], 'Work screen'],
  [['Themes', 'Widgets'], 'Widgets'],
  [['Themes', 'Lock screen'], 'Lock screen'],
  [['Themes', 'Lock screen', 'Notifications'], 'Notifications'],
  [['Themes', 'Lock screen', 'Emergency card'], 'Emergency card'],
  [['Themes', 'Notification Center'], 'Notification Center'],
  [['Themes', 'Notification Center', 'Hide message words'], 'Hide message words'],
  [['Themes', 'Notification Center', 'Blocked apps'], 'Blocked apps'],
  [['Themes', 'Notification Center', 'Notification history'], 'Notification history'],
  [['Themes', 'Notification Center', 'Notification history', 'Statistics'], 'Statistics'],
  [['Themes', 'Notification Center', 'Notification history', 'Rules'], 'Rules'],
  [['Themes', 'Notification Center', 'Notification history', 'Rules', 'New rule'], 'New rule'],
  [['Themes', 'Notification Center', 'Notification history', 'History settings'], 'History settings'],
  [['Themes', 'Notification Center', 'Reminders'], 'Reminders'],
  [['Themes', 'Notification Center', 'Reminders', 'New reminder'], 'New reminder'],
  [['Themes', 'Control Center'], 'Control Center'],
  [['Themes', 'Control Center', 'Buttons'], 'Buttons'],
  [['Themes', 'Focus'], 'Focus'],
  [['Themes', 'Focus', 'Driving'], 'Driving'],
  [['Themes', 'Screen time'], 'Screen time'],
  [['Themes', 'Screen time', 'Limit another app'], 'Limit an app'],
  [['Themes'], 'Themes'],
  [['Dialer'], 'Dialer'],
  [['Themes', 'Charging'], 'Charging'],
  [['Phone check'], 'Phone check'],
  [['Backup and Restore'], 'Backup and Restore'],
  [['About and updates'], 'About and updates'],
];

test.each(PAGES)('%j opens, and Back leads out the way it came', async (way, title) => {
  await s.go(...way);
  expect(s.title()).toBe(title);
  for (let left = way.length; left > 0; left--) await s.tap('Back');
  expect(s.title()).toBeUndefined();
});

test('the home screen choices are saved', async () => {
  await s.go('Home screen', 'Icon shape', 'Circle', 'Icon size', 'Large', 'Icon colour', 'One colour', 'Font', 'Classic', 'Search bar');
  await s.go('Work screen', 'Work screen', 'Saturday too', 'From', '8 AM', 'Back');
  await s.go('App drawer', 'Suggested apps', 'Layout', 'All apps', 'Rows on one screen', '5', 'Hidden apps', 'Notes', 'Back', 'Back', 'Back');
  await s.go('Dialer', 'Ask before calling');
  expect(settings()).toMatchObject({
    iconShape: 'circle', iconSize: 'large', themedIcons: true, font: 'classic', searchBar: false, workScreen: true, workSaturday: true, workFrom: 8,
    suggestions: true, drawerView: 'all', rows: 5, hidden: ['q'], askBeforeCalling: false,
  });
});

test('every wallpaper is on its page at once, with nothing to swipe for, and a tap puts it up', async () => {
  await s.go('Wallpaper');
  for (const choice of CHOICES) expect(s.named(`${nameOf(choice)} wallpaper`)).toBeTruthy();
  expect(s.root.findAllByType(ScrollView).filter((list) => list.props.horizontal)).toHaveLength(0);
  await s.tap('Moonlight wallpaper');
  expect([settings().wallpaper, loadLock().wallpaper]).toEqual(['waves-moonlight', 'waves-moonlight']);
  await s.go('Home', 'Rose wallpaper');
  expect([settings().wallpaper, loadLock().wallpaper]).toEqual(['petals-rose', 'waves-moonlight']);
  await s.go('Lock', 'Copper wallpaper');
  expect([settings().wallpaper, loadLock().wallpaper]).toEqual(['petals-rose', 'glass-copper']);
});

test('several wallpapers are chosen with taps, numbered as they were tapped, and the last one stays', async () => {
  await s.go('Wallpaper', 'Copper wallpaper', 'Wallpapers: Several');
  // It begins with the one that is up.
  expect([settings().wallpaper, settings().several.ids]).toEqual(['several', ['glass-copper']]);
  await s.go('Ocean wallpaper', 'Dusk wallpaper', 'Copper wallpaper', 'Change', 'Every 15 minutes', 'Mixed order');
  expect(settings().several).toMatchObject({ ids: ['petals-ocean', 'waves-dusk'], pace: '15m', mixed: true });
  expect([loadLock().wallpaper, loadLock().several]).toEqual(['several', settings().several]);
  // The home screen alone, then the lock screen back to one: each keeps its own.
  await s.go('Change: Home', 'Fern wallpaper', 'Change: Lock', 'Wallpapers: One');
  expect(settings().several.ids).toEqual(['petals-ocean', 'waves-dusk', 'petals-fern']);
  expect(['petals-ocean', 'waves-dusk']).toContain(loadLock().wallpaper);
  // Those chosen before are still there.
  await s.go('Wallpapers: Several');
  expect(loadLock().several.ids).toEqual(['petals-ocean', 'waves-dusk']);
  await s.go('Ocean wallpaper', 'Dusk wallpaper');
  expect([loadLock().wallpaper, loadLock().several.ids]).toEqual(['several', ['waves-dusk']]);
});

test('with several on both screens: the same picture, or different ones', async () => {
  await s.go('Wallpaper', 'Copper wallpaper', 'Wallpapers: Several');
  // With one picture there is nothing to tell apart.
  expect(s.named('Lock and home screen: Different pictures')).toBeUndefined();
  await s.go('Ocean wallpaper', 'Lock and home screen: Different pictures');
  expect([loadLock().wallpaper, loadLock().apart]).toEqual(['same', true]);
  // Chosen further, the two go on out of the same ones.
  await s.go('Fern wallpaper', 'Lock and home screen: Same picture');
  expect([loadLock().wallpaper, loadLock().apart, settings().several.ids.length]).toEqual(['same', false, 3]);
  // A list of the lock screen's own is different by itself.
  await s.go('Change: Lock', 'Fern wallpaper', 'Change: Both');
  expect(s.named('Lock and home screen: Different pictures')!.props.accessibilityState).toEqual({ selected: true });
});

test('an unlock can bring the next wallpaper only while the lock screen is the launcher’s', async () => {
  await s.go('Wallpaper', 'Wallpapers: Several', 'Change');
  expect(answers()[0]).toBe('Every unlock');
  await act(async () => void runBackLayer());
  mockService = false;
  await s.go('Change');
  expect(answers()[0]).toBe('Every 15 minutes');
});

test('a bottom icon takes another app, and the phone’s own again', async () => {
  await s.go('Home screen', 'Bottom icons', 'Third icon', 'Notes');
  // Chosen: the page closes by itself.
  expect(s.title()).toBe('Bottom icons');
  expect(settings().dock).toEqual(['', '', 'q', '']);
  // The row over the list: the one the phone would open by itself.
  await s.go('Third icon', 'Browser');
  expect(settings().dock).toEqual(['', '', '', '']);
});

test('Back clears a search before it closes Settings, and a page before that', async () => {
  await s.type('Search settings', 'bank');
  expect(s.named('Bank mode')).toBeTruthy();
  expect(s.named('Wallpaper')).toBeUndefined();
  let used = false;
  await act(async () => void (used = runBackLayer()));
  expect(used).toBe(true);
  expect(s.field('Search settings').props.value).toBe('');
  await s.type('Search settings', 'dock');
  await s.tap('Bottom icons');
  expect(s.title()).toBe('Bottom icons');
  await act(async () => void runBackLayer());
  expect(s.title()).toBeUndefined();
  expect(s.field('Search settings').props.value).toBe('dock');
});

test('a question is closed by Back without an answer, and a tap on the answer in use changes nothing', async () => {
  await s.go('Light or dark');
  expect(answers()).toEqual(['Light', 'Dark', 'Automatic']);
  await act(async () => void runBackLayer());
  expect(answers()).toEqual([]);
  expect(mockFake.store.get('themeMode')).toBeUndefined();
  await s.go('Light or dark', 'Dark');
  expect(mockFake.store.get('themeMode')).toBe('dark');
  await s.go('Light or dark', 'Light');
});

test('the Notification Center’s choices are saved, and words of an app are hidden', async () => {
  await s.go('Notification Center', 'Group by app', 'Hide message words', 'Chat');
  expect(loadNc()).toEqual({ stack: false, hidden: ['p'], clear: 'foot' });
});

test('one centre switched off leaves the swipe to the other; both off give it back to Android', async () => {
  const swipe = () => mockFake.store.get('topSwipe');
  await s.go('Notification Center', 'Notification Center');
  expect(settings()).toMatchObject({ notificationCenter: false, controlCenter: true });
  expect(swipe()).toBeUndefined();
  await s.go('Back', 'Control Center', 'Control Center');
  expect(settings().controlCenter).toBe(false);
  expect(swipe()).toBe('off');
  await s.tap('Control Center');
  expect(swipe()).toBe('on');
});

test('the status bar: on or off on a page of its own, and Bank mode on the first one', async () => {
  await s.go('iPhone status bar', 'iPhone status bar');
  expect(s.isOn('iPhone status bar')).toBe(false);
  expect(mockFake.store.get('statusBar')).toBe('off');
  // Switched off, there is nothing to choose about it.
  expect(s.named('Battery percentage')).toBeUndefined();
  expect(mockCalls).toEqual([]);
  await s.tap('Back');
  const said = jest.spyOn(ToastAndroid, 'show').mockImplementation(() => {});
  await s.tap('Bank mode');
  expect(said).toHaveBeenCalledWith(expect.stringContaining('Bank mode on'), expect.anything());
  said.mockRestore();
  expect(mockCalls).toEqual(['off']);
  expect(s.isOn('Bank mode')).toBe(true);
  expect(mockFake.store.get('bankMode')).toBe('on');
  // Off on purpose: nothing for the first page to complain about.
  expect(s.named('Finish setup')).toBeUndefined();
  // Turning something on that needs the service leads to Android's page for it.
  await s.go('iPhone status bar', 'iPhone status bar');
  expect(mockCalls).toEqual(['off', 'service']);
});

const barLook = () => JSON.parse(mockFake.store.get('barLook') ?? '{}');

test('the empty space in the status bar: by itself, and a switch for each thing in it', async () => {
  await s.go('iPhone status bar', 'Empty space');
  expect(s.isOn('Fill the empty space')).toBe(true);
  expect(s.isOn('Missed calls')).toBe(true);
  await s.go('Steps', 'Phone is hot');
  expect(barLook().leaves).toEqual(['hot', 'steps']);
  await s.tap('Steps');
  expect(barLook().leaves).toEqual(['hot']);
  await s.tap('Fill the empty space');
  expect(barLook().room).toBe(false);
  expect(s.named('Missed calls')).toBeUndefined();
});

test('the status bar: the battery’s number, the icons, the speed, the second SIM, size and height', async () => {
  await s.tap('iPhone status bar');
  // Nothing chosen: nothing kept, and it is as it comes.
  expect(mockFake.store.get('barLook')).toBeUndefined();
  expect(s.shows('Off')).toBe(true);
  await s.go('Background', 'Always black');
  expect(barLook().ground).toBe('black');
  await s.go('Background', 'Like the screen');
  expect(barLook().ground).toBe('screen');
  await s.go('Battery percentage', 'Inside');
  expect(barLook().percent).toBe('in');
  await s.go('Battery percentage', 'Outside');
  expect(barLook().percent).toBe('out');
  await s.go('Battery size', 'Large');
  expect(barLook()).toMatchObject({ percent: 'out', battery: 'large', size: 'normal' });
  await s.go('Battery percentage', 'Off', 'Notification icons', 'Stacked', 'Notification icons', 'Number only', 'Size', 'Large', 'Height', 'Lower', 'Internet speed', 'Second SIM');
  expect(barLook()).toMatchObject({ percent: 'off', battery: 'large', apps: 'count', size: 'large', down: 2, speed: false, second: false });
  expect(s.isOn('Internet speed')).toBe(false);
});

test('the pill: when it is there, how it looks, what a tap does and what it shows', async () => {
  await s.go('iPhone status bar', 'Black pill', 'Show the pill', 'When in use', 'Length', 'Long', 'Light edge', 'Strong', 'A tap opens', 'The app', 'Downloads');
  expect(s.title()).toBe('Black pill');
  expect(barLook()).toMatchObject({ pill: 'busy', length: 'long', edge: 'strong', tap: 'app', hides: ['downloads'] });
  await s.go('Music', 'Downloads');
  expect(barLook().hides).toEqual(['music']);
  // Without a pill there is nothing more to choose.
  await s.go('Show the pill', 'Off');
  expect(barLook().pill).toBe('off');
  expect(s.named('Length')).toBeUndefined();
  expect(s.named('Music')).toBeUndefined();
});

test('the pill: each app that was in it can be left out', async () => {
  await s.go('iPhone status bar', 'Black pill', 'Apps');
  expect(s.shows('No app yet')).toBe(true);
  await s.go('Back', 'Back', 'Back');
  // The Android side writes the apps it has shown; one that is gone from the phone is not listed.
  mockFake.store.set('pillSeen', 'p,gone.from.phone,q,launcherkit.dialer');
  await s.go('iPhone status bar', 'Black pill', 'Apps');
  expect([s.isOn('Chat'), s.isOn('Notes'), s.isOn('Phone')]).toEqual([true, true, true]);
  expect(s.shows('gone.from.phone')).toBe(false);
  await s.tap('Chat');
  expect(JSON.parse(mockFake.store.get('pillHidden')!)).toEqual(['p']);
  expect(s.isOn('Chat')).toBe(false);
  await s.tap('Back');
  expect(s.shows('1 off')).toBe(true);
  await s.go('Apps', 'Chat');
  expect(JSON.parse(mockFake.store.get('pillHidden')!)).toEqual([]);
});

test('the lock screen: what is chosen here counts for every saved one', async () => {
  await s.go('Lock screen', 'New lock screen', 'Darker at night', 'Notifications', 'Before unlocking', 'Show everything', 'Show them', 'One by one');
  expect(loadScreens().screens.map((l) => [l.nightDim, l.privacy, l.notes])).toEqual([[false, 'show', 'list'], [false, 'show', 'list']]);
  await s.go('Back', 'Lock screen');
  expect(mockFake.store.get('lockScreenOn')).toBe('on');
});

test('the glass of the Control Center and the clock on charge are kept', async () => {
  await s.go('Control Center', 'Blur behind it', 'Strong');
  expect(settings().panelBlur).toBe('strong');
  await s.go('Back', 'Charging', 'Charging animation', 'Remind me at 80%');
  expect(mockFake.store.get('chargingAnimationOn')).toBe('off');
  expect(mockFake.store.get('chargeReminder')).toBe('on');
});

test('Control Center buttons are taken off and put on at once', async () => {
  await s.go('Control Center', 'Buttons', 'Remove Torch');
  expect((saved.get('settings') as { tiles: string[] }).tiles).not.toContain('torch');
  await s.type('Find a control or an app', 'torch');
  await s.tap('Add Torch');
  expect((saved.get('settings') as { tiles: string[] }).tiles.at(-1)).toBe('torch');
});

test('a page asked for from outside opens over whatever is open, and Recent apps lists what is locked and hidden', async () => {
  mockFake.store.set('recentsLocked', JSON.stringify(['p', 'gone.app', 'launcherkit.dialer']));
  mockFake.store.set('recentsHidden', JSON.stringify(['q']));
  s.unmount();
  const { HelpSheet } = require('../src/components/HelpSheet');
  const { LauncherSettingsProvider } = require('../src/settings/LauncherSettings');
  const updates = { supported: false, isUpdatePending: false, manual: 'idle', busy: false, checkNow: () => {}, apply: () => {} };
  const page = (asked: object | null, visible = true) => (
    <LauncherSettingsProvider>
      <HelpSheet visible={visible} asked={asked} updates={updates} onAddWidgets={() => {}} />
    </LauncherSettingsProvider>
  );
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(page(null, false))));
  await act(async () => tree.update(page({ page: 'recents' })));
  s = treeOf(tree);
  expect(s.title()).toBe('Recent apps');
  expect(s.named('Unlock Phone')).toBeTruthy();
  await s.go('Unlock Chat', 'Show Notes');
  expect(JSON.parse(mockFake.store.get('recentsLocked')!)).toEqual(['gone.app', 'launcherkit.dialer']);
  expect(JSON.parse(mockFake.store.get('recentsHidden')!)).toEqual([]);
  expect(s.named('Show Notes')).toBeUndefined();
  // Asked for once: Back leads to the first page, and it does not come again by itself.
  await s.tap('Back');
  expect(s.title()).toBeUndefined();
});

const kept = (key: string) => mockFake.store.get(key);

test('a Focus: who gets through, its wallpaper and hours are kept; its switch turns it on and off', async () => {
  await s.go('Focus', 'Work', 'Calls', 'Favourites', 'Messages', 'Nobody', 'Two calls in a row', 'Wallpaper', 'Ocean', 'At a set time', 'From', '10:00 AM', 'Days', 'Every day');
  expect(JSON.parse(kept('focus')!).work).toEqual({ calls: 'favourites', texts: 'nobody', twice: false, wallpaper: 'petals-ocean', home: 'same', auto: true, from: 600, to: 1080, days: 'all' });
  expect(mockCalls.filter((c) => c === 'focus').length).toBeGreaterThan(5);
  await s.tap('Work');
  expect(JSON.parse(kept('focusNow')!)).toMatchObject({ mode: 'work', until: 0, auto: false });
  expect(s.isOn('Work')).toBe(true);
  await s.tap('Work');
  expect(JSON.parse(kept('focusNow')!).mode).toBe('');
  expect(JSON.parse(kept('focusNow')!).ended).toBeGreaterThan(0);
});

test('screen time: today, another day by its bar, and a daily limit by a tap on an app', async () => {
  await s.go('Screen time');
  expect(s.shows('1 h 5 min')).toBe(true);
  expect(s.shows('12 unlocks · usually 45 min')).toBe(true);
  // A few seconds are not listed.
  expect(s.shows('app')).toBe(true);
  expect(s.named('app')).toBeUndefined();
  await s.go('Chat', '30 min');
  expect(JSON.parse(kept('appLimits')!)).toEqual({ p: 30 });
  expect(mockCalls).toContain('extras');
  expect(s.shows('30 min a day')).toBe(true);
  await s.go('Limit another app', 'Notes', '1 h', 'Back');
  expect(JSON.parse(kept('appLimits')!)).toEqual({ p: 30, q: 60 });
  const bar = s.root.findAll((n) => typeof n.type === 'string' && /, 45 min$/.test(n.props.accessibilityLabel ?? ''))[0];
  await act(async () => s.root.findAll((n) => n.props.accessibilityLabel === bar.props.accessibilityLabel && n.props.onPress)[0].props.onPress());
  expect(s.shows('1 unlock ')).toBe(true);
  await s.go('Notes', 'No limit');
  expect(JSON.parse(kept('appLimits')!)).toEqual({ p: 30 });
});

test('screen time asks for the access first', async () => {
  mockUsage = false;
  await s.go('Screen time');
  expect(s.shows('Tap, then allow usage access for Phone Themes')).toBe(true);
});

test('the charging clock and the taps on the back', async () => {
  await s.go('Charging');
  expect(s.isOn('Charging clock')).toBe(true);
  await s.go('Look', 'With hands', 'Charging clock');
  expect([kept('standByFace'), kept('standBy')]).toEqual(['hands', 'off']);
  expect(s.named('Look')).toBeUndefined();
  await s.go('Back', 'Movement and touch');
  expect(s.named('How firm')).toBeUndefined();
  await s.go('Tap the back twice', 'Screenshot', 'How firm', 'Light');
  expect([kept('backTap'), kept('backTapForce')]).toEqual(['screenshot', 'soft']);
  expect(mockCalls.filter((c) => c === 'extras').length).toBeGreaterThanOrEqual(3);
});

test('the first page has one line for each app; all of the phone app’s own settings are under Dialer, and found by name', async () => {
  for (const label of ['Themes', 'Dialer', 'Phone check', 'Backup and Restore', 'About and updates']) expect(s.named(label)).toBeTruthy();
  for (const label of ['Wallpaper', 'Home screen', 'Focus', 'Phone calls']) expect(s.named(label)).toBeFalsy();
  const { findSettings } = require('../src/components/help/search');
  const where = (query: string) => findSettings(query).map((e: { title: string; where?: string }) => [e.title, e.where]);
  expect(where('spam')).toEqual([['Calls', 'Dialer']]);
  expect(where('wallpaper')[0]).toEqual(['Wallpaper', 'Themes']);
  expect(where('block')).toContainEqual(['Blocked numbers', 'Dialer']);
});
