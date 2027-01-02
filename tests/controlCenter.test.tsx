import { CLEAR_STYLES, ClearButton } from '../src/controlcenter/ClearButton';
import { AppState, Dimensions, PanResponder, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';
import { dropIndex, moveTo } from '../src/controlcenter/EditGrid';
// Both centres and their pages in Settings: the logic, and the screens against a stand-in for the Android side.
import { atEnd, beganLow, isUp } from '../src/controlcenter/Panel';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { shared as mockFake } from './helpers';
import { openSettings, type Tree } from './settingsTree';

const mockCalls: unknown[][] = [];
let mockSet = 'ok';
let mockReminders: object[] = [];
let mockSaveFails = false;
let mockHistory: object[] = [];

jest.mock('../modules/launcher-kit', () => {
  const kit: Record<string, unknown> = {
    ...require('./helpers').shared.kit,
    hasNotificationAccess: () => true,
    getNotificationsVersion: () => 1,
    getNotifications: () => [],
    addListener: () => ({ remove: () => {} }),
    haptic: () => true,
    getSetting: () => null,
    getNowPlaying: () => null,
    setSetting: () => {},
    isLockServiceOn: () => false,
    openLockServiceSettings: () => {},
    getAppIconAsync: async () => '',
    getInstalledAppsAsync: async () => [],
    getDefaultAppsAsync: async () => ({}),
    getPhoneStatus: () => ({ batteryLevel: 50, charging: false, darkTheme: false }),
  };
  return { LauncherKit: new Proxy(kit, { get: (t, n: string) => (n in t ? t[n] : () => null) }) };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaView: (p: object) => <View {...p} />,
  };
});
jest.mock('../src/controlcenter/native', () => {
  const store = new Map<string, unknown>();
  const cc = {
    getState: () => ({
      battery: 80, charging: true, health: 'Good', temperature: 31, network: 'wifi', internet: true, wifi: true, bluetooth: false,
      airplane: false, location: true, nfc: null, batterySaver: false, hasTorch: true, torch: false, ringer: 0, dnd: false,
      canDnd: false, canWrite: false, rotation: false, brightness: 0.5, autoBrightness: false, timeout: 30000,
      volumes: [{ name: 'media', level: 5, min: 0, max: 15 }], storageFree: 5e10, storageTotal: 2e11,
      touchSounds: true, touchVibration: true, dialTones: true, fontScale: 1, torchLevels: 1, vpn: false, speedDown: 50, signal: 3,
      operator: null, service: false, recording: false, canRecord: true,
    }),
    set: (name: string, v: number) => (mockCalls.push(['set', name, v]), mockSet),
    openPage: (p: string) => (mockCalls.push(['page', p]), true),
    openAccess: (a: string) => (mockCalls.push(['access', a]), true),
    openHistory: () => true,
    snoozeNotification: (k: string, m: number) => (mockCalls.push(['snooze', k, m]), true),
    getDevice: () => ({ model: 'Test', android: '15', patch: '2026-12-01', processor: 'x', ramFree: 3e9, ramTotal: 8e9, voltage: 4, screen: '1 × 1' }),
    getBluetoothDevices: () => null,
    action: (name: string, v: number) => (mockCalls.push(['action', name, v]), name === 'lockNow' ? 'needs_service' : 'ok'),
    readClipboard: () => 'copied words',
    quickTap: (id: string) => (mockCalls.push(['quick', id]), 'ok'),
    copyText: () => {},
    scanCodeAsync: async () => 'hello',
    getHistoryAsync: async () => mockHistory,
    changeHistoryAsync: async (...a: unknown[]) => void mockCalls.push(['history', ...a]),
    reminderAccess: () => ({ notify: true, exact: true }),
    saveReminderAsync: async (json: string) => {
      mockCalls.push(['save', JSON.parse(json)]);
      if (mockSaveFails) throw new Error('disk full');
    },
    changeReminderAsync: async (...a: unknown[]) => void mockCalls.push(['reminder', ...a]),
  };
  return {
    controlCenter: cc,
    store,
    readSaved: (k: string) => store.get(k) ?? null,
    writeSaved: (k: string, v: unknown) => void store.set(k, v),
    getReminders: async () => mockReminders,
  };
});

import { Linking, PermissionsAndroid, Platform, StyleSheet, ToastAndroid } from 'react-native';
import { Controls } from '../src/controlcenter/Controls';
import { controlCenter } from '../src/controlcenter/native';
import { Panel } from '../src/controlcenter/Panel';
import { pullDown } from '../src/systemPanels';
import { byApp, isLive, Now } from '../src/controlcenter/Now';
import { mayRing } from '../src/controlcenter/ringing';
import { along, isAcross, pageAfter, Row } from '../src/controlcenter/row';
import { CONTROLS, DEFAULT_TILES, moveUp, searchControls, under as underName } from '../src/controlcenter/tiles';
import { qrRows } from '../src/controlcenter/ToolSheet';
import {
  canSaveReminder, categoryOf, dayAndDate, decorate, filterHistory, groupByApp, historyStats, readCcSettings, reminderTime, setOverride, statistics, whenText,
  type HistoryItem,
} from '../src/controlcenter/logic';

const store = (jest.requireMock('../src/controlcenter/native') as { store: Map<string, unknown> }).store;
const NOON = new Date(2026, 5, 15, 12, 0).getTime();
const item = (over: Partial<HistoryItem>): HistoryItem => ({
  id: 1, packageName: 'p', appName: 'Chat', title: 'Hello', text: 'there', category: 'personal', kind: '', postedAt: NOON,
  viewed: false, pinned: false, important: false, archived: false, ...over,
});

let r: ReactTestRenderer | undefined;
/** Settings, for the tests that begin there. */
let s: Tree | undefined;
beforeEach(() => {
  jest.useFakeTimers();
  mockFake.store.clear();
  store.clear();
  mockCalls.length = 0;
  mockSet = 'ok';
  mockReminders = [];
  mockSaveFails = false;
  mockHistory = [];
});
afterEach(() => {
  act(() => r?.unmount());
  s?.unmount();
  r = s = undefined;
  jest.useRealTimers();
});

const settle = (ms = 1) => act(async () => void jest.advanceTimersByTime(ms));
/** It begins with what was read last; right after the first picture the phone is read anew. */
const open = async () => {
  await act(async () => {
    r = create(<Controls cc={controlCenter!} />);
  });
  await settle();
};
/** Opens Settings at a page, by the rows that lead to it. */
const settingsAt = async (...way: string[]) => {
  s = await openSettings();
  for (const row of way) {
    await s.tap(row);
    await settle();
  }
  return s;
};
const press = async (label: string) => {
  const hit = r!.root.findAll((n) => {
    if (typeof n.props?.onPress !== 'function') return false;
    if (n.props.accessibilityLabel === label || n.props.title === label) return true;
    return n.findAll((c) => c.props?.children === label).length > 0;
  });
  if (!hit.length) throw new Error(`No button "${label}"`);
  // The innermost one that has it.
  await act(async () => hit[hit.length - 1].props.onPress());
  await settle();
};
// Press and hold the empty space of the controls.
const hold = async () => {
  const hit = r!.root.findAll((n) => n.props?.testID === 'controls-page' && typeof n.props.onLongPress === 'function');
  if (!hit.length) throw new Error('No empty space to hold');
  await act(async () => hit[hit.length - 1].props.onLongPress());
  await settle();
};
const shows = (text: string) => JSON.stringify(r!.toJSON()).includes(text);
/** What a screen reader says about how the button of this name stands. */
const label = (name: string) => JSON.stringify(r!.root.findAll((n) => n.props?.accessibilityLabel === name && typeof n.props.accessibilityState?.selected === 'boolean').map((n) => [n.props.accessibilityState.selected, n.props.accessibilityHint])[0]);

test('history is off until asked for, and saved settings are read safely', () => {
  expect(readCcSettings(null).record).toBe(false);
  expect(readCcSettings({ record: 'yes', retentionDays: 5 })).toMatchObject({ record: false, retentionDays: 30 });
});

test('history filters, counts and reminder times', () => {
  const items = [item({ id: 1 }), item({ id: 2, archived: true }), item({ id: 3, viewed: true, important: true, postedAt: NOON - 3 * 86_400_000 })];
  const all = { view: 'all', category: '', today: false, query: '' } as const;
  expect(filterHistory(items, all, NOON).map((n) => n.id)).toEqual([1, 3]);
  expect(filterHistory(items, { ...all, today: true }, NOON).map((n) => n.id)).toEqual([1]);
  expect(filterHistory(items, { ...all, view: 'archived' }, NOON).map((n) => n.id)).toEqual([2]);
  expect(filterHistory(items, { ...all, query: 'HELL', category: 'office' }, NOON)).toEqual([]);
  expect(historyStats(items, NOON)).toEqual({ today: 1, unread: 1, important: 0 });
  const at = reminderTime(NOON, 1, 9, 30);
  expect(whenText(at, NOON)).toBe('Tomorrow 9:30 am');
  expect(canSaveReminder('Tea', NOON - 1, 'none', NOON)).toBe(false);
  expect(canSaveReminder('Tea', NOON - 1, 'daily', NOON)).toBe(true);
  expect(canSaveReminder('  ', at, 'none', NOON)).toBe(false);
});

test('switches change the phone, and a missing permission is explained before Android is opened', async () => {
  await open();
  await press('Torch');
  expect(mockCalls).toContainEqual(['set', 'torch', 1]);
  mockSet = 'needs_dnd';
  await press('Do not disturb');
  expect(shows('Do Not Disturb access')).toBe(true);
  expect(mockCalls.some((c) => c[0] === 'access')).toBe(false);
  await press('Open the setting');
  expect(mockCalls).toContainEqual(['access', 'dnd']);
});

test('silent is skipped until it is allowed, and Wi-Fi is switched through quick settings', async () => {
  await open();
  await hold();
  await press('More settings');
  await press('Ring');
  expect(mockCalls).toContainEqual(['set', 'ringer', 1]);
  await press('Close more settings');
  await press('Wi-Fi');
  // Its switch is pressed like Hotspot's and Flight mode's: nothing opens.
  expect(mockCalls).toContainEqual(['quick', 'wifi']);
  await act(async () => void jest.advanceTimersByTime(3000));
  expect(mockCalls).not.toContainEqual(['page', 'wifi']);
  // Still as it was after a while: the switch was not found, and Android's small pop-up is the way.
  await act(async () => void jest.advanceTimersByTime(4000));
  expect(mockCalls).toContainEqual(['page', 'wifi']);
});

test('Scan QR on a phone where Google’s scanner never answers: the camera, once; never over the scanner’s own page', async () => {
  const cc = jest.requireMock('../src/controlcenter/native').controlCenter;
  const before = cc.scanCodeAsync;
  const was = AppState.currentState;
  const cameras = () => mockCalls.filter((c) => c[1] === 'camera').length;
  let fails: (e: Error) => void = () => {};
  cc.scanCodeAsync = () => new Promise((_, no) => void (fails = no));
  for (const [state, times] of [['background', 0], ['active', 1]] as const) {
    AppState.currentState = state;
    mockCalls.length = 0;
    await open();
    await press('Scan QR');
    await settle(4000);
    expect(cameras()).toBe(0);
    await settle(4000);
    expect(cameras()).toBe(times);
    act(() => r!.unmount());
  }
  // Left before it was given up: nothing opens over what the person went on to.
  mockCalls.length = 0;
  await open();
  await press('Scan QR');
  act(() => r!.unmount());
  await settle(8000);
  expect(cameras()).toBe(0);
  // Told at once that it cannot: the camera at once, and no second time.
  await open();
  await press('Scan QR');
  await act(async () => fails(new Error('no scanner')));
  expect(cameras()).toBe(1);
  expect(shows('Point the camera at the code.')).toBe(true);
  await settle(8000);
  expect(cameras()).toBe(1);
  cc.scanCodeAsync = before;
  AppState.currentState = was;
});

test('Screen record starts at a press and is lit at once; pressed again it stops', async () => {
  const cc = jest.requireMock('../src/controlcenter/native').controlCenter;
  const before = cc.getState;
  let going = false;
  cc.getState = () => ({ ...before(), service: true, record: going });
  await open();
  await press('Screen record');
  expect(mockCalls).toContainEqual(['quick', 'record']);
  expect(label('Screen record')).toContain('Recording');
  going = true;
  await act(async () => void jest.advanceTimersByTime(13000));
  expect(label('Screen record')).toContain('Recording');
  await press('Screen record');
  expect(mockCalls.filter((c) => c[1] === 'record')).toHaveLength(2);
  expect(label('Screen record')).not.toContain('Recording');
  going = false;
  await act(async () => void jest.advanceTimersByTime(13000));
  expect(label('Screen record')).not.toContain('Recording');
  // Never this app's own recorder, which asks to share the screen.
  expect(mockCalls.some((c) => c[1] === 'recordStart')).toBe(false);
  cc.getState = before;
});

test('mobile data and Bluetooth are switched at a press too, with Android’s own way behind it', async () => {
  const cc = jest.requireMock('../src/controlcenter/native').controlCenter;
  const before = cc.getState;
  cc.getState = () => ({ ...before(), service: true, mobileData: true });
  await open();
  await press('More connections');
  await act(async () => void jest.advanceTimersByTime(600));
  await press('Mobile data');
  await press('Bluetooth');
  expect(mockCalls).toEqual(expect.arrayContaining([['quick', 'mobileData'], ['quick', 'bluetooth']]));
  expect(mockCalls.some((c) => c[0] === 'page' || c[1] === 'bluetoothOn')).toBe(false);
  // Bluetooth, pressed last, has not come on.
  await act(async () => void jest.advanceTimersByTime(7000));
  expect(mockCalls.some((c) => c[1] === 'bluetoothOn')).toBe(true);
  cc.getState = before;
});

describe('names of what the phone is joined to', () => {
  const cc = jest.requireMock('../src/controlcenter/native').controlCenter;
  const before = cc.getState;
  const P = PermissionsAndroid.PERMISSIONS;
  let allowed: string[] = [];
  let answer: string = 'granted';
  let asked: string[][] = [];
  const stands = (over: object) => {
    cc.getState = () => ({ ...before(), service: true, bluetooth: true, mobileData: true, wifiName: null, bluetoothName: null, bluetoothBattery: null, ...over });
  };
  /** The small name under a round button. */
  const under = (name: string) => r!.root.findAll((n) => n.props?.accessibilityLabel === name && typeof n.props.onPress === 'function')[0].findAll((n) => n.type === ('Text' as never)).map((n) => n.props.children).flat().at(-1);
  const heldDown = async (name: string) => {
    await act(async () => r!.root.findAll((n) => n.props?.accessibilityLabel === name && typeof n.props.onLongPress === 'function')[0].props.onLongPress());
    await settle(400);
  };
  beforeEach(() => {
    allowed = [];
    answer = 'granted';
    asked = [];
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue(34);
    jest.spyOn(PermissionsAndroid, 'check').mockImplementation(async (p) => allowed.includes(p));
    jest.spyOn(PermissionsAndroid, 'requestMultiple').mockImplementation(async (list) => {
      asked.push([...list]);
      if (answer === 'granted') allowed.push(...list);
      return Object.fromEntries(list.map((p) => [p, answer])) as never;
    });
  });
  afterEach(() => {
    cc.getState = before;
    jest.restoreAllMocks();
  });

  test('Wi-Fi, the Bluetooth device with its battery and the operator stand there while they are on', async () => {
    allowed = [P.ACCESS_FINE_LOCATION, P.BLUETOOTH_CONNECT];
    stands({ wifiName: 'Home', bluetoothName: 'My Buds', bluetoothBattery: 80, operator: 'Operator', mobileType: '5G' });
    await open();
    expect(under('Wi-Fi')).toBe('Home');
    expect(label('Wi-Fi')).toBe('[true,"Home"]');
    await press('More connections');
    await settle(2600);
    expect(shows('My Buds · 80%') && shows('Operator · 5G') && shows('Home')).toBe(true);
    expect(asked).toEqual([]);
    expect(store.has('namesAsked')).toBe(false);
    // Off, or joined to nothing: its own name and how it stands.
    stands({ wifi: false, wifiName: 'Home', airplane: true, operator: 'Operator', mobileType: '5G' });
    await settle(1100);
    expect(shows('Home') || shows('Operator') || shows('My Buds')).toBe(false);
    expect(label('Wi-Fi')).toBe('[false,"Off"]');
    expect(label('Bluetooth')).toBe('[true,"On"]');
  });

  test('what Android wants allowed is explained once, and asked for only at a press', async () => {
    stands({});
    await open();
    expect(under('Wi-Fi')).toBe('Wi-Fi');
    await settle(1500);
    expect(shows('Precise') && shows('Nearby devices')).toBe(true);
    expect(asked).toEqual([]);
    await press('Not now');
    await settle(3000);
    expect(shows('Precise')).toBe(false);
    act(() => r?.unmount());
    await open();
    await settle(3000);
    expect(shows('Precise')).toBe(false);
    // Still there under the held button.
    await heldDown('Wi-Fi');
    await press('Show the name');
    expect(asked).toEqual([[P.ACCESS_FINE_LOCATION, P.ACCESS_COARSE_LOCATION]]);
    await heldDown('Wi-Fi');
    expect(shows('Show the name')).toBe(false);
  });

  test('allowed on the card, both are asked for together; Location switched off is said', async () => {
    stands({ location: false });
    await open();
    await settle(1500);
    await press('Allow');
    expect(asked).toEqual([[P.ACCESS_FINE_LOCATION, P.ACCESS_COARSE_LOCATION, P.BLUETOOTH_CONNECT]]);
    expect(shows('Switch Location on')).toBe(true);
    await heldDown('Wi-Fi');
    await press('Switch Location on to see the name');
    expect(mockCalls).toContainEqual(['page', 'location']);
  });

  test('where Android does not ask any more, the app’s own settings page opens', async () => {
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    answer = 'never_ask_again';
    stands({ bluetooth: false });
    await open();
    await settle(1500);
    expect(shows('Nearby devices')).toBe(false);
    await press('Allow');
    expect(settings).toHaveBeenCalled();
  });

  test('an app built before them asks for nothing', async () => {
    await open();
    await settle(3000);
    expect(store.has('namesAsked')).toBe(false);
  });
});

test('switched, Wi-Fi opens nothing; nor does it once the centre is closed', async () => {
  const cc = jest.requireMock('../src/controlcenter/native').controlCenter;
  const before = cc.getState;
  await open();
  await press('Wi-Fi');
  cc.getState = () => ({ ...before(), wifi: false });
  await act(async () => void jest.advanceTimersByTime(9000));
  expect(mockCalls).not.toContainEqual(['page', 'wifi']);
  cc.getState = before;
  await act(async () => void jest.advanceTimersByTime(1100));
  await press('Wi-Fi');
  await act(async () => r!.unmount());
  await act(async () => void jest.advanceTimersByTime(9000));
  expect(mockCalls.filter((c) => c[0] === 'quick')).toHaveLength(2);
  expect(mockCalls).not.toContainEqual(['page', 'wifi']);
});

test('shortcuts can be removed and added', async () => {
  await open();
  await hold();
  await press('Remove Wi-Fi');
  await press('Add Screenshot');
  await press('Done');
  const saved = store.get('settings') as { tiles: string[] };
  expect(saved.tiles).toContain('screenshot');
  expect(saved.tiles).not.toContain('wifi');
});

test('the player shows only while music is on', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  await open();
  expect(shows('Sample Song')).toBe(false);
  await act(async () => r!.unmount());
  kit.getNowPlaying = () => ({ packageName: 'm', title: 'Sample Song', artist: 'Sample Artist', playing: true, art: null });
  await open();
  await act(async () => void jest.advanceTimersByTime(2100));
  expect(shows('Sample Song')).toBe(true);
  kit.getNowPlaying = () => null;
});

test('actions run, a tile that needs Accessibility says so, and the tools open', async () => {
  await open();
  await hold();
  await press('Add Timer 5 min');
  await press('Done');
  await press('Timer 5 min');
  expect(mockCalls).toContainEqual(['action', 'timer', 5]);
  await hold();
  await press('Add Lock phone');
  await press('Done');
  await press('Lock phone');
  expect(shows('under Accessibility')).toBe(true);
  await hold();
  await press('More settings');
  await press('Clipboard');
  expect(shows('copied words')).toBe(true);
});

test('saving history starts only when asked, and an entry can be pinned', async () => {
  mockHistory = [item({ title: 'Lunch?' })];
  const page = await settingsAt('Notification Center', 'Notification history');
  expect(page.isOn('Save history')).toBe(false);
  expect(store.get('settings')).toBeUndefined();
  await page.tap('Save history');
  expect(store.get('settings')).toMatchObject({ record: true });
  await settle();
  await page.go('Lunch?', 'Pinned');
  expect(mockCalls).toContainEqual(['history', 'read', 1, false]);
  expect(mockCalls).toContainEqual(['history', 'pin', 1, true]);
});

test('a rule needs a condition and an action before it can be saved', async () => {
  const page = await settingsAt('Notification Center', 'Notification history', 'Rules', 'New rule');
  expect(page.named('Save')!.props.disabled).toBe(true);
  await page.type('Words', 'salary');
  expect(page.named('Save')!.props.disabled).toBe(true);
  await page.tap('Alert me');
  expect(page.named('Save')!.props.disabled).toBe(false);
  await page.tap('Save');
  expect(store.get('rules')).toEqual([expect.objectContaining({ id: 1, keyword: 'salary', alert: true, name: 'salary' })]);
  // Saved, the page goes by itself, and the rule is in the list under it.
  await settle(1000);
  expect(page.title()).toBe('Rules');
  await page.go('salary', 'Use this rule', 'Save');
  expect(store.get('rules')).toEqual([expect.objectContaining({ id: 1, on: false })]);
});

/** Turns one of the wheels a step on, as a screen reader does. */
const turnWheel = (page: Tree, label: string) =>
  act(async () => page.root.findAll((n) => n.props?.accessibilityLabel === label && !!n.props.onAccessibilityAction)[0].props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));

test('a reminder is made for later and saved', async () => {
  jest.setSystemTime(NOON);
  const page = await settingsAt('Notification Center', 'Reminders', 'New reminder');
  expect(page.named('Save')!.props.disabled).toBe(true);
  await page.type('Reminder', 'Pay rent');
  await turnWheel(page, 'Day');
  await page.go('Repeat', 'Every month', 'Save');
  const saved = mockCalls.find((c) => c[0] === 'save')![1] as { title: string; dueAt: number; repeat: string };
  expect(saved).toMatchObject({ title: 'Pay rent', repeat: 'monthly' });
  expect(whenText(saved.dueAt, NOON)).toMatch(/^Tomorrow 1:0[05] pm$/);
  await settle(1000);
  expect(page.title()).toBe('Reminders');
});

test('a reminder that could not be saved is kept on screen and says so', async () => {
  jest.setSystemTime(NOON);
  mockSaveFails = true;
  const page = await settingsAt('Notification Center', 'Reminders', 'New reminder');
  await page.type('Reminder', 'Pay rent');
  await page.tap('Save');
  await settle(1000);
  expect(page.title()).toBe('New reminder');
  expect(page.field('Reminder').props.value).toBe('Pay rent');
  expect(page.shows('could not be saved')).toBe(true);
});

test('a rung reminder can be snoozed, one still to come cannot', async () => {
  const base = { note: '', priority: 'normal', repeat: 'none', done: false, startAt: NOON };
  mockReminders = [{ ...base, id: 1, title: 'Rung', dueAt: null }, { ...base, id: 2, title: 'Later', dueAt: NOON + 1e9 }];
  jest.setSystemTime(NOON);
  const page = await settingsAt('Notification Center', 'Reminders');
  await page.tap('Later');
  expect(page.named('Snooze 10 min')).toBeUndefined();
  await page.tap('Back');
  await settle(1000);
  await page.go('Rung', 'Snooze 10 min');
  expect(mockCalls).toContainEqual(['reminder', 'snooze', 1]);
  // The circle in the list marks it done without opening it.
  await settle(1000);
  await page.tap('Done: Later');
  expect(mockCalls).toContainEqual(['reminder', 'done', 2]);
});

test('a swipe down opens the launcher’s own panels, each with its contents', async () => {
  const opened: boolean[] = [];
  pullDown(false, (quick) => opened.push(quick));
  pullDown(true, (quick) => opened.push(quick));
  expect(opened).toEqual([false, true]);
  await act(async () => {
    r = create(<Panel kind="controls" onClose={() => {}} />);
  });
  expect(shows('Torch')).toBe(true);
  await act(async () => r!.unmount());
  await act(async () => {
    r = create(<Panel kind="notifications" onClose={() => {}} />);
  });
  // Only the heading and what is on the phone: no tabs, no card when empty, no buttons under the list.
  expect(shows('Notification Center')).toBe(true);
  for (const gone of ['caught up', 'Customize', 'History', 'Controls']) expect(shows(gone)).toBe(false);
});

test('finer kinds and priorities are worked out, and a correction wins', () => {
  expect(categoryOf(item({ text: 'Suspicious sign-in to your account' }))).toBe('security');
  expect(categoryOf(item({ kind: 'otp' }))).toBe('otp');
  expect(categoryOf(item({ kind: 'bill', category: 'payments' }))).toBe('bills');
  expect(categoryOf(item({ packageName: 'com.phonepe.app', category: 'payments' }))).toBe('upi');
  expect(categoryOf(item({ packageName: 'com.netflix.mediaclient' }))).toBe('entertainment');
  const [a] = decorate([item({ category: 'shopping' })], {});
  expect(a.priority).toBe('low');
  const [b] = decorate([item({ category: 'shopping' })], setOverride({}, 1, { priority: 'critical', category: 'office' }));
  expect(b).toMatchObject({ priority: 'critical', category: 'office', important: true });
});

test('grouping by app and the counts', () => {
  const items = [
    item({ id: 1, packageName: 'a', appName: 'A' }),
    item({ id: 2, packageName: 'b', appName: 'B', postedAt: NOON + 1 }),
    item({ id: 3, packageName: 'a', appName: 'A', postedAt: NOON - 10 * 86_400_000 }),
  ];
  expect(groupByApp(items).map((g) => [g.appName, g.items.length])).toEqual([['B', 1], ['A', 2]]);
  const s = statistics(items, NOON);
  expect([s.today, s.week, s.month]).toEqual([2, 2, 3]);
  expect(s.byApp[0]).toEqual(['A', 2]);
  expect(s.byDay.map((d) => d.count)).toEqual([0, 0, 0, 0, 0, 0, 2]);
});

test('from a saved notification: a reminder, a corrected kind, and the statistics page', async () => {
  jest.setSystemTime(NOON);
  mockHistory = [item({ title: 'Pay the milk' })];
  store.set('settings', { record: true });
  const said = jest.spyOn(ToastAndroid, 'show').mockImplementation(() => {});
  const page = await settingsAt('Notification Center', 'Notification history');
  await page.go('Pay the milk', 'Remind me', 'In 1 hour');
  const made = mockCalls.find((c) => c[0] === 'save')![1] as { title: string; dueAt: number };
  expect(made.title).toBe('Pay the milk');
  expect(Math.round((made.dueAt - NOON) / 60_000)).toBe(60);
  expect(said).toHaveBeenCalledWith(expect.stringContaining('Reminder set for'), expect.anything());
  said.mockRestore();
  await settle(1000);
  await page.go('Kind', 'Office');
  expect(store.get('overrides')).toMatchObject({ 1: { category: 'office' } });
  await settle(1000);
  await page.go('Back', 'Statistics');
  expect(page.shows('Last 30 days')).toBe(true);
});

test('all of the history is deleted only after a question', async () => {
  const { ConfirmDialog } = require('../src/components/ConfirmDialog');
  await act(async () => {
    r = create(<ConfirmDialog />);
  });
  const page = await settingsAt('Notification Center', 'Notification history', 'History settings');
  await page.tap('Delete all history');
  expect(mockCalls).toEqual([]);
  expect(shows('Delete all history?')).toBe(true);
  await press('Delete');
  expect(mockCalls).toEqual([['history', 'clear', 0, false]]);
});

test('tiles: defaults, unknown ones dropped, order and the search', () => {
  expect(readCcSettings(null).tiles).toEqual(DEFAULT_TILES);
  expect(readCcSettings({ tiles: ['wifi', 'nonsense', 'app:a.b', 'wifi'] }).tiles).toEqual(['wifi', 'app:a.b']);
  expect(searchControls('blue').map((c) => c.id)).toEqual(['bluetooth']);
  expect(moveUp(['a', 'b', 'c'], 'c')).toEqual(['a', 'c', 'b']);
  expect(qrRows('hello')!.length).toBe(21);
});

/** A finger on the open panel: goes there in `steps`, then lifts. Says whether the panel took it. */
async function onPanel(kind: 'notifications' | 'controls', onClose: () => void = () => {}) {
  const made = jest.spyOn(PanResponder, 'create');
  await act(async () => {
    r = create(<Panel kind={kind} onClose={onClose} />);
  });
  const pan = made.mock.calls[0][0];
  made.mockRestore();
  const { height } = Dimensions.get('window');
  /** `from`: how far down the screen it begins, 0 to 1. `vx`, `vy`: how fast it goes as it lifts, in dp a millisecond. */
  type Way = { dx?: number; dy?: number; vx?: number; vy?: number; from?: number; steps?: number };
  return async ({ dx = 0, dy = 0, vx = 0, vy = 0, from = 0.5, steps = 10 }: Way, ms = 1500) => {
    const top = height * from;
    const began = Date.now();
    const e = (x: number, y: number) => ({ nativeEvent: { pageX: 180 + x, pageY: top + y, timestamp: Date.now() - began } }) as GestureResponderEvent;
    // As React Native counts it: from where the panel took the finger.
    let taken: { dx: number; dy: number } | null = null;
    const g = (x: number, y: number, speed = {}) =>
      ({ dx: x - (taken?.dx ?? 0), dy: y - (taken?.dy ?? 0), vx: 0, vy: 0, moveY: top + y, y0: 0, ...speed }) as PanResponderGestureState;
    await act(async () => {
      expect(pan.onStartShouldSetPanResponderCapture!(e(0, 0), g(0, 0))).toBe(false);
      for (let i = 1; i <= steps; i++) {
        jest.advanceTimersByTime(8);
        const [x, y] = [(dx * i) / steps, (dy * i) / steps];
        if (taken) pan.onPanResponderMove!(e(x, y), g(x, y));
        else if (pan.onMoveShouldSetPanResponderCapture!(e(x, y), g(x, y))) {
          taken = { dx: x, dy: y };
          pan.onPanResponderGrant!(e(x, y), g(x, y));
        }
      }
      const last = g(dx, dy, { vx, vy });
      if (taken) pan.onPanResponderRelease!(e(dx, dy), last);
      // As React Native does straight after.
      Object.assign(last, { dx: 0, dy: 0, vx: 0, vy: 0 });
    });
    await settle(ms);
    return !!taken;
  };
}
/** The heading of the page with the notifications. */
const isHeading = (n: ReactTestInstance) => typeof n.type === 'string' && n.props.accessibilityRole === 'header' && n.props.children === 'Notification Center';
/** Whether something with this label is there and not on a page out of sight. */
const onShow = (label: string) =>
  r!.root.findAll((n) => typeof n.type === 'string' && (label === 'Notification Center' ? isHeading(n) : n.props.accessibilityLabel === label)).some((n) => {
    for (let up: typeof n | null = n; up; up = up.parent) if (up.props.accessibilityElementsHidden) return false;
    return true;
  });
const page = () => r!.root.findAll((n) => typeof n.type === 'string' && /^Shortcuts, page/.test(n.props.accessibilityLabel ?? ''))[0]?.props.accessibilityLabel;
const inNotifications = () => onShow('Notification Center') && !onShow('Edit controls');
const inControls = () => onShow('Edit controls') && !onShow('Notification Center');
const manyTiles = () => {
  store.set('moreShortcuts', 3);
  store.set('settings', { tiles: [...DEFAULT_TILES, ...searchControls('').map((c) => c.id)] });
};

test('Notification Center: right to left leads to Control Center, left to right leads nowhere', async () => {
  const swipe = await onPanel('notifications');
  expect(inNotifications()).toBe(true);
  // No clock of its own (the owner, 1 Jan 2027): the status bar has the time.
  expect(onShow('Clock style')).toBe(false);
  await swipe({ dx: 200 });
  expect(inNotifications()).toBe(true);
  await swipe({ dx: -200 });
  expect(inControls()).toBe(true);
});

test('Control Center: left to right leads back, right to left on to the further shortcuts, the music and the connections, and each end stops', async () => {
  manyTiles();
  const swipe = await onPanel('controls');
  expect(inControls()).toBe(true);
  const last = Number(page()!.split(' of ')[1]);
  expect(last).toBeGreaterThan(1);
  // Which of the three signs at the top is lit.
  const lit = () => r!.root.findAll((n) => n.props.accessibilityRole === 'tab' && n.props.accessibilityState?.selected)[0].props.accessibilityLabel;
  const sign = (at: number) => (at <= last ? 'Controls page' : at === last + 1 ? 'Music page' : 'Connections page');
  // Ten one way: a page each, and it stays on the last one. It never comes round to the notifications.
  for (let i = 1; i <= 10; i++) {
    await swipe({ dx: -60, vx: -1.5 });
    expect(inControls()).toBe(true);
    expect(lit()).toBe(sign(i + 1));
    expect(page()).toBe(`Shortcuts, page ${Math.min(last, i + 1)} of ${last}`);
  }
  // Ten back: the pages again, then the notifications, and there it stays.
  for (let at = last + 1; at > -5; at--) {
    await swipe({ dx: 60, vx: 1.5 });
    if (at < 1) {
      expect(inNotifications()).toBe(true);
      continue;
    }
    expect(lit()).toBe(sign(at));
    expect(page()).toBe(`Shortcuts, page ${Math.min(at, last)} of ${last}`);
  }
});

test('a quick flick a busy phone tells of in a single step still turns the page, a slow touch does not', async () => {
  const swipe = await onPanel('notifications');
  // 40 dp in 8 ms, and lifted: there is no further movement after the one that took it.
  await swipe({ dx: -40, steps: 1 });
  expect(inControls()).toBe(true);
  await swipe({ dx: 40, steps: 1 });
  expect(inNotifications()).toBe(true);
  await swipe({ dx: -12, steps: 1 });
  expect(inNotifications()).toBe(true);
});

test('a small drag, one taken back and one that is mostly up or down turn nothing', async () => {
  const swipe = await onPanel('controls');
  for (const drag of [{ dx: 40 }, { dx: 150, vx: -1 }, { dx: 30, dy: 100 }, { dx: 30, dy: -100 }, { dy: 200 }, { dy: -200 }, { dy: 300, from: 0.1 }]) {
    await swipe(drag);
    expect(inControls()).toBe(true);
    expect(onShow('Aeroplane mode') && onShow('Brightness')).toBe(true);
  }
});

test('while the editor or a tool is open, no swipe leads away from it or closes it', async () => {
  let closed = 0;
  const swipe = await onPanel('controls', () => (closed += 1));
  await hold();
  expect(shows('Touch and hold to move')).toBe(true);
  expect(await swipe({ dx: 250, vx: 2 })).toBe(false);
  expect(await swipe({ dy: -250, vy: -2, from: 0.95 })).toBe(false);
  expect(shows('Touch and hold to move')).toBe(true);
  expect(closed).toBe(0);
  await press('Done');
  await swipe({ dx: 250 });
  expect(inNotifications()).toBe(true);
});

test('with one centre switched off there is nothing to go to', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  const { getSetting } = kit;
  kit.getSetting = (key: string) => (key === 'launcherSettings' ? JSON.stringify({ version: 13, notificationCenter: false }) : null);
  const swipe = await onPanel('controls');
  kit.getSetting = getSetting;
  await swipe({ dx: 300, vx: 2 });
  expect(inControls()).toBe(true);
  expect(r!.root.findAll(isHeading)).toHaveLength(0);
});

test('a drag up from low down closes a centre, once; from anywhere else it does nothing', async () => {
  for (const kind of ['notifications', 'controls'] as const) {
    let closed = 0;
    const swipe = await onPanel(kind, () => (closed += 1));
    expect(await swipe({ dy: -300, vy: -2, from: 0.6 })).toBe(false);
    expect(await swipe({ dy: -40, from: 0.95 })).toBe(true);
    expect(closed).toBe(0);
    await swipe({ dy: -200, from: 0.95 });
    await swipe({ dy: -200, from: 0.95 });
    expect(closed).toBe(1);
    await act(async () => r!.unmount());
  }
});

test('a long list pulled on from its end closes the centre only when the pull begins low, and never from the editor', async () => {
  const { height } = Dimensions.get('window');
  let closed = 0;
  const pull = async (from: number, offset = 400) => {
    const list = r!.root.findAll((n) => typeof n.props.onScrollEndDrag === 'function' && typeof n.props.onContentSizeChange === 'function')[0].props;
    const at = { nativeEvent: { contentOffset: { x: 0, y: offset } } };
    await act(async () => {
      list.onLayout({ nativeEvent: { layout: { width: 360, height: 600 } } });
      list.onContentSizeChange(360, 1000);
      list.onTouchStart({ nativeEvent: { pageY: height * from } });
      list.onScroll(at);
      list.onScrollBeginDrag(at);
      list.onScrollEndDrag(at);
    });
    await settle(1500);
    return closed;
  };
  await onPanel('controls', () => (closed += 1));
  // From the middle, or before the end: scrolling, nothing else.
  expect(await pull(0.5)).toBe(0);
  expect(await pull(0.95, 200)).toBe(0);
  await hold();
  expect(await pull(0.95)).toBe(0);
  await press('Done');
  expect(await pull(0.95)).toBe(1);
  expect(await pull(0.95)).toBe(1);
});

test('the row: one page a swipe at most, never past an end, whatever is done to it and whenever', () => {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const [both, last] of [[true, 1], [true, 2], [true, 4], [false, 3]] as const) {
    const row = new Row(1, both);
    row.across(360);
    row.reach(last, true);
    for (let i = 0; i < 3000; i++) {
      const was = row.page;
      const dx = Math.round((random() - 0.5) * 700);
      const vx = (random() - 0.5) * 4;
      row.take();
      for (let k = 1; k <= 3; k++) {
        row.follow((dx * k) / 3);
        jest.advanceTimersByTime(random() * 20);
      }
      row.release(dx, vx);
      expect(Math.abs(row.page - was)).toBeLessThanOrEqual(1);
      if (row.page !== was) expect(Math.sign(row.page - was)).toBe(-Math.sign(dx));
      expect(row.page).toBeGreaterThanOrEqual(both ? 0 : 1);
      expect(row.page).toBeLessThanOrEqual(last);
      // Caught again in the middle of the turn as often as not.
      jest.advanceTimersByTime(random() * 900);
    }
    jest.advanceTimersByTime(2000);
    expect(row.resting()).toBe(row.page);
    expect((row.at as unknown as { __getValue: () => number }).__getValue()).toBe(row.page);
  }
});

test('the row: the two centres lie side by side, wherever it stands', () => {
  const row = new Row(0, true);
  const x = (part: ReturnType<typeof along>) => (part as unknown as { __getValue: () => number }).__getValue();
  const notes = along(row.at, { from: 0, to: 1, wide: 360, before: true });
  const controls = along(row.at, { from: 0, to: 1, wide: 360, start: 360 });
  const grid = along(row.at, { from: 1, to: 3, wide: 300, after: true });
  for (let at = -1; at <= 4; at += 0.05) {
    row.at.setValue(at);
    // On the screen at the same time they are always a whole screen apart.
    if (at >= 0 && at <= 1) expect(x(controls) - x(notes)).toBeCloseTo(360);
    if (at >= 1) expect([x(notes), x(controls)]).toEqual([-360, 0]);
    if (at <= 0) expect(x(controls)).toBe(360);
    // Pulled past an end, a page gives a little and no more.
    expect(x(notes)).toBeLessThanOrEqual(360 * 0.26);
    expect(x(grid)).toBeGreaterThanOrEqual(-600 - 300 * 0.26 - 0.001);
  }
  row.at.setValue(2);
  expect(x(grid)).toBe(-300);
});

test('how far or how fast a swipe must go', () => {
  // Far enough, or a short flick; a slow short one, or one flicked back at its end, stays.
  expect(pageAfter(0, -100, 0, 360, 0, 2)).toBe(1);
  expect(pageAfter(0, -30, -0.8, 360, 0, 2)).toBe(1);
  expect(pageAfter(0, -60, 0, 360, 0, 2)).toBe(0);
  expect(pageAfter(1, -200, 0.8, 360, 0, 2)).toBe(1);
  expect(pageAfter(1, 200, 0.2, 360, 0, 2)).toBe(0);
  expect(pageAfter(0, 300, 2, 360, 0, 2)).toBe(0);
  expect(pageAfter(2, -300, -2, 360, 0, 2)).toBe(2);
  expect(isAcross(80, 10)).toBe(true);
  expect(isAcross(-12, 9)).toBe(true);
  expect(isAcross(7, 0)).toBe(false);
  expect(isAcross(30, 60)).toBe(false);
});

test('the bars let a swipe across them pass, and keep the finger once they are moved', async () => {
  const made = jest.spyOn(PanResponder, 'create');
  await open();
  const bars = made.mock.calls.map((c) => c[0]).filter((c) => !!c.onPanResponderTerminationRequest && !!c.onStartShouldSetPanResponder);
  made.mockRestore();
  expect(bars.length).toBeGreaterThanOrEqual(2);
  const brightness = r!.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Brightness')[0];
  await act(async () => brightness.props.onLayout({ nativeEvent: { layout: { width: 70, height: 160 } } }));
  const e = { nativeEvent: { locationX: 30, locationY: 80 } } as GestureResponderEvent;
  const g = (dx: number, dy: number) => ({ dx, dy }) as PanResponderGestureState;
  const [bar] = bars;
  await act(async () => {
    bar.onPanResponderGrant!(e, g(0, 0));
    bar.onPanResponderMove!(e, g(-20, 3));
    expect(bar.onPanResponderTerminationRequest!(e, g(-20, 3))).toBe(true);
    bar.onPanResponderTerminate!(e, g(-20, 3));
  });
  // Neither the swipe nor the finger that strayed sideways has set the brightness.
  expect(mockCalls.filter((c) => c[0] === 'set')).toEqual([]);
  await act(async () => {
    bar.onPanResponderGrant!(e, g(0, 0));
    bar.onPanResponderMove!(e, g(2, -40));
    expect(bar.onPanResponderTerminationRequest!(e, g(2, -40))).toBe(false);
    bar.onPanResponderRelease!(e, g(2, -40));
  });
  expect(mockCalls).toContainEqual(['set', 'brightness', 0.75]);
});

test('a switch pressed in one centre is right in the other at once', async () => {
  const cc = controlCenter! as unknown as { getState: () => object; set: (name: string, v: number) => string };
  const { getState, set } = cc;
  let torch = false;
  cc.getState = () => ({ ...getState(), torch });
  cc.set = (name, v) => {
    if (name === 'torch') torch = v === 1;
    return 'ok';
  };
  const swipe = await onPanel('notifications');
  await settle(1000);
  await settle(200);
  const lit = () => r!.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Torch').map((n) => n.props.accessibilityState.selected);
  expect(lit()).toEqual([false, false]);
  const [foot] = r!.root.findAll((n) => n.props.accessibilityLabel === 'Torch' && typeof n.props.onPress === 'function');
  await act(async () => foot.props.onPress());
  expect(lit()).toEqual([true, true]);
  await swipe({ dx: -200 });
  expect(inControls()).toBe(true);
  Object.assign(cc, { getState, set });
});

/** A stack is opened by a tap on it: it has no arrow of its own. */
const openStack = () => act(async () => r!.root.findAll((n) => String(n.props?.accessibilityHint).startsWith('Opens the stack') && !!n.props.onPress)[0].props.onPress());

test('the day and its date stand in one line above the heading, and turn with the day; an open stack has the page to itself', async () => {
  jest.setSystemTime(new Date(2027, 0, 2, 23, 59, 30));
  const n = (key: string) => ({ key, packageName: 'Water', appName: 'Water', title: key, text: '', postTime: 1, secret: false, clearable: true });
  await act(async () => {
    r = create(<Now items={[n('one'), n('two')]} onOpened={() => {}} />);
  });
  /** The words of the page, from the top down. */
  const words = () => r!.root.findAll((x) => typeof x.type === 'string' && typeof x.props.children === 'string').map((x) => String(x.props.children));
  expect(words().slice(0, 2)).toEqual([dayAndDate(Date.now()), 'Notification Center']);
  expect(words()[0]).toMatch(/^Saturday (2 January|January 2)$/);
  await settle(32_000);
  expect(words()[0]).toMatch(/^Sunday (3 January|January 3)$/);
  await openStack();
  await settle(1200);
  expect(words().filter((w) => /Sunday|Notification Center/.test(w))).toEqual([]);
});

test('one app\u2019s notifications can be cleared from its card', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  const gone: string[] = [];
  const n = (key: string, packageName: string) => ({ key, packageName, appName: packageName, title: key, text: '', postTime: 1, secret: false, clearable: true });
  kit.dismissNotification = (k: string) => gone.push(k);
  await act(async () => {
    r = create(<Now items={[n('one', 'Water'), n('two', 'Water'), n('three', 'Work')]} onOpened={() => {}} />);
  });
  // Closed, the stack shows the newest and says how many are under it.
  expect(r!.root.findAll((x) => x.props?.accessibilityLabel === 'Water, 2').length).toBeGreaterThan(0);
  expect(shows('three')).toBe(true);
  expect(shows('two')).toBe(false);
  await openStack();
  await settle(1200);
  expect(shows('two')).toBe(true);
  // The opened stack has the page to itself.
  expect(shows('three')).toBe(false);
  // Show less fans it shut again.
  await press('Show less from Water');
  await settle(1200);
  expect([shows('two'), shows('three')]).toEqual([false, true]);
  await openStack();
  await settle(1200);
  await press('Clear Water');
  expect(gone).toEqual(['one', 'two']);
  await settle(1200);
  expect([shows('"one"'), shows('"two"'), shows('"three"')]).toEqual([false, false, true]);
});

test('one notification is cleared by touch and hold, a closed stack all at once, and one without buttons has no arrow', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  const gone: string[] = [];
  const n = (key: string, packageName = key) => ({ key, packageName, appName: packageName, title: key, text: '', postTime: 1, secret: false, clearable: true });
  kit.dismissNotification = (k: string) => gone.push(k);
  // The button for all of them beside the title, so that "Clear" is the held one's alone.
  jest.spyOn(kit, 'getSetting').mockImplementation((key) => (key === 'ncLook' ? JSON.stringify({ clear: 'cross' }) : null));
  await act(async () => {
    r = create(<Now items={[n('one'), n('two'), n('three'), n('a1', 'Chat'), n('a2', 'Chat'), n('a3', 'Chat')]} onOpened={() => {}} />);
  });
  // Not those on their way out: no finger and no screen reader finds them.
  const cards = () =>
    r!.root.findAll((x) => !!x.props?.onLongPress && !!x.props.onAccessibilityAction && typeof x.type !== 'string', { deep: false }).filter((x) => {
      for (let up: typeof x | null = x; up; up = up.parent) if (up.props.pointerEvents === 'none') return false;
      return true;
    });
  await act(async () => cards()[0].props.onLongPress());
  await press('Clear');
  expect(gone).toEqual(['one']);
  // "two" is of no app one comes back to, and brought no button: no arrow and no Snooze. "Chat" is one, but lies in a stack.
  expect(r!.root.findAll((x) => /^Show (details|all)/.test(String(x.props?.accessibilityLabel)))).toEqual([]);
  await act(async () => cards()[0].props.onLongPress());
  await press('Clear');
  expect(gone).toEqual(['one', 'two']);
  // A screen reader has it as an action of the card.
  await act(async () => cards()[0].props.onAccessibilityAction({ nativeEvent: { actionName: 'clear' } }));
  expect(gone).toEqual(['one', 'two', 'three']);
  await act(async () => cards()[0].props.onLongPress());
  await press('Clear all 3');
  expect(gone).toEqual(['one', 'two', 'three', 'a1', 'a2', 'a3']);
  jest.mocked(kit.getSetting).mockRestore();
});

test('at the foot: torch, Do not disturb, the button that clears all, camera; with nothing left to clear it dims in its place', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  const gone: string[] = [];
  kit.dismissNotification = (k: string) => gone.push(k);
  const n = (key: string, clearable: boolean) => ({ key, packageName: key, appName: key, title: key, text: '', postTime: 1, secret: false, clearable, rings: !clearable });
  await act(async () => {
    r = create(<Now items={[n('one', true), n('call', false), n('two', true)]} onOpened={() => {}} />);
  });
  const row = () => {
    const names = ['Torch', 'Do not disturb', 'Clear all', 'Camera'];
    return r!.root.findAll((x) => typeof x.type === 'string' && names.includes(x.props.accessibilityLabel)).map((x) => x.props.accessibilityLabel);
  };
  expect(row()).toEqual(['Torch', 'Do not disturb', 'Clear all', 'Camera']);
  await press('Clear all');
  // Out of sight at once, and off the phone when Undo has had its time.
  await settle(1500);
  expect(row()).toEqual(['Torch', 'Do not disturb', 'Camera']);
  expect([shows('Undo'), shows('two'), gone]).toEqual([true, false, []]);
  await settle(3500);
  expect(gone).toEqual(['one', 'two']);
  expect(shows('Undo')).toBe(false);
  await act(async () => r!.update(<Now items={[n('call', false)]} onOpened={() => {}} />));
  // The others do not move: the button stays, but does nothing.
  expect(row()).toEqual(['Torch', 'Do not disturb', 'Clear all', 'Camera']);
  const clear = () => r!.root.findAll((x) => typeof x.type === 'string' && x.props.accessibilityLabel === 'Clear all')[0].props.accessibilityState;
  expect(clear()).toEqual({ disabled: true });
  // A page that never had anything to clear has none.
  await act(async () => r!.update(<Now key="new" items={[n('call', false)]} onOpened={() => {}} />));
  expect(row()).toEqual(['Torch', 'Do not disturb', 'Camera']);
});

test.each(CLEAR_STYLES.map((c) => c.id))('the clear button as “%s” clears', async (kind) => {
  const onClear = jest.fn();
  await act(async () => {
    r = create(<ClearButton kind={kind} count={3} look={{}} onClear={onClear} />);
  });
  await press('Clear all');
  // The one with two taps asks first.
  if (kind === 'two') {
    expect(onClear).not.toHaveBeenCalled();
    await press('Clear all, tap to confirm');
  }
  expect(onClear).toHaveBeenCalledTimes(1);
});

/**
 * A finger on the `index`th notification of the open panel, `dx` across in `steps`. The panel is asked before the card
 * under it, as React Native does. Says who took the swipe.
 */
async function onNotification(index: number, dx: number, { dy = 0, steps = 10, rest = 0 } = {}) {
  const [panel, ...cards] = r!.root.findAll((v) => typeof v.type === 'string' && !!v.props.onMoveShouldSetResponder).map((v) => v.props);
  const card = cards[index];
  const began = Date.now();
  let last = { x: 90, y: 400 };
  const at = (part: number) => {
    const now = { x: 90 + dx * part, y: 400 + dy * part };
    const time = Date.now() - began + 1;
    const touch = {
      touchActive: true, startPageX: 90, startPageY: 400, startTimeStamp: 1, currentPageX: now.x, currentPageY: now.y, currentTimeStamp: time,
      previousPageX: last.x, previousPageY: last.y, previousTimeStamp: time - 8,
    };
    last = now;
    return {
      nativeEvent: { pageX: now.x, pageY: now.y, timestamp: time, touches: [touch] },
      touchHistory: { touchBank: [touch], numberActiveTouches: 1, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: time },
    };
  };
  let owner: typeof panel | undefined;
  await act(async () => {
    const start = at(0);
    for (const v of [panel, card]) expect(v.onStartShouldSetResponderCapture(start)).toBe(false);
    for (let i = 1; i <= steps; i++) {
      jest.advanceTimersByTime(8);
      const e = at(i / steps);
      if (owner) owner.onResponderMove(e);
      else {
        if (panel.onMoveShouldSetResponderCapture(e)) owner = panel;
        else if (!card.onMoveShouldSetResponderCapture(e) && card.onMoveShouldSetResponder(e)) owner = card;
        owner?.onResponderGrant(e);
      }
    }
    jest.advanceTimersByTime(rest);
    owner?.onResponderRelease(at(1));
  });
  await settle(1200);
  return owner === undefined ? 'nobody' : owner === panel ? 'panel' : 'card';
}

test('a swipe to the right clears the one notification under the finger, one to the left still leads to Control Center', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  const n = (key: string, packageName = key, clearable = true) => ({ key, packageName, appName: packageName, title: `${key} title`, text: '', postTime: 1, secret: false, clearable });
  const there = [n('one'), n('two'), n('c1', 'Chat'), n('c2', 'Chat'), n('kept', 'kept', false)];
  const gone: string[] = [];
  Object.assign(kit, { getNotifications: () => there, dismissNotification: (k: string) => gone.push(k) });
  await act(async () => {
    r = create(<Panel kind="notifications" onClose={() => {}} />);
  });
  await settle(1000);
  expect(shows('one title')).toBe(true);
  // Too short a way, straight down, or taken back: it stays.
  expect(await onNotification(0, 60, { steps: 20, rest: 100 })).toBe('card');
  expect(await onNotification(0, 20, { dy: 200 })).toBe('nobody');
  expect(gone).toEqual([]);
  // Far enough: that one, and no other.
  expect(await onNotification(0, 250)).toBe('card');
  expect(gone).toEqual(['one']);
  expect([shows('one title'), shows('two title'), inNotifications()]).toEqual([false, true, true]);
  // A quick flick that a busy phone tells of in one step.
  expect(await onNotification(0, 70, { steps: 1 })).toBe('card');
  expect(gone).toEqual(['one', 'two']);
  // Of a closed stack only the one on top, and the next comes up; one that Android keeps is put away for a day.
  await onNotification(0, 250);
  expect(gone).toEqual(['one', 'two', 'c1']);
  expect([shows('c1 title'), shows('c2 title')]).toEqual([false, true]);
  await onNotification(0, 250);
  expect(gone).toEqual(['one', 'two', 'c1', 'c2']);
  mockCalls.length = 0;
  await onNotification(0, 250);
  expect(mockCalls).toContainEqual(['snooze', 'kept', 1440]);
  expect(shows('kept title')).toBe(true);
  // To the left the page turns, also with the finger on a notification, and nothing is cleared.
  expect(await onNotification(0, -250)).toBe('panel');
  await settle(1500);
  expect(inControls()).toBe(true);
  expect(gone).toHaveLength(4);
  kit.getNotifications = () => [];
});

test('pushed aside, the top card of a stack uncovers the next one; a recording that the phone keeps gives a little and comes back; an app keeps its place', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  const n = (key: string, packageName: string, postTime: number, clearable = true, ongoing = false) => ({ key, packageName, appName: packageName, title: `${key} title`, text: '', postTime, secret: false, clearable, ...(ongoing ? { ongoing, chronometer: true } : {}) });
  const there = [n('c1', 'Chat', 9), n('s1', 'Shop', 8), n('c2', 'Chat', 7), n('rec', 'recorder', 6, false, true)];
  const gone: string[] = [];
  Object.assign(kit, { getNotifications: () => there, dismissNotification: (k: string) => gone.push(k) });
  await act(async () => {
    r = create(<Panel kind="notifications" onClose={() => {}} />);
  });
  // What was read last has gone again after that.
  await settle();
  await settle(1500);
  const titles = () => r!.root.findAll((v) => typeof v.type === 'string' && typeof v.props.children === 'string' && / title$/.test(v.props.children)).map((v) => v.props.children.slice(0, -6));
  expect(titles()).toEqual(['c1', 's1', 'rec']);
  // A finger on it: the next one lies under it, for the eye only.
  const touched = r!.root.findAll((v) => typeof v.type === 'string' && typeof v.props.onTouchStart === 'function');
  await act(async () => touched.at(-1)!.props.onTouchStart());
  expect(titles()).toEqual(['c2', 'c1', 's1', 'rec']);
  await onNotification(0, 250);
  expect(gone).toEqual(['c1']);
  // The stack stays above the shop, though what is on top of it now is older.
  expect(titles()).toEqual(['c2', 's1', 'rec']);
  mockCalls.length = 0;
  await onNotification(2, 250);
  expect([gone, mockCalls.filter(([what]) => what === 'snooze'), titles()]).toEqual([['c1'], [], ['c2', 's1', 'rec']]);
  kit.getNotifications = () => [];
});

test('holding a notification can block its app here, and it can be shown again', async () => {
  const n = (key: string, packageName: string) => ({ key, packageName, appName: packageName, title: key, text: '', postTime: 1, secret: false, clearable: true });
  await act(async () => {
    r = create(<Now items={[n('first-glass', 'Water'), n('three', 'Work')]} onOpened={() => {}} />);
  });
  await act(async () => r!.root.findAll((x) => !!x.props?.onLongPress && typeof x.type !== 'string')[0].props.onLongPress());
  await press('Block Water here');
  await settle(1200);
  expect(shows('first-glass')).toBe(false);
  expect(shows('three')).toBe(true);
  await press('Blocked apps');
  await press('Show Water again');
  expect(shows('first-glass')).toBe(true);
});

test('clear all removes what it can and snoozes what Android keeps', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  const gone: string[] = [];
  const n = (key: string, clearable: boolean) => ({ key, packageName: key, appName: key, title: `${key} title`, text: '', postTime: 1, secret: false, clearable });
  kit.dismissNotification = (k: string) => gone.push(k);
  await act(async () => {
    r = create(<Now items={[n('running', false), n('plain', true)]} onOpened={() => {}} />);
  });
  await press('Clear all');
  await settle(5000);
  expect(gone).toEqual(['plain']);
  expect(mockCalls).toContainEqual(['snooze', 'running', 1440]);
  // The phone did not let go of it: it is listed again.
  await settle(2500);
  expect([shows('running title'), shows('plain title')]).toEqual([true, false]);
});

test('Undo brings all of them back; one that said something new meanwhile stays; a page that goes clears at once', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  const gone: string[] = [];
  kit.dismissNotification = (k: string) => gone.push(k);
  const n = (key: string, postTime = 1) => ({ key, packageName: key, appName: key, title: `${key} title`, text: '', postTime, secret: false, clearable: true });
  await act(async () => {
    r = create(<Now items={[n('one'), n('two')]} onOpened={() => {}} />);
  });
  await press('Clear all');
  await settle(1500);
  expect([shows('one title'), shows('two title')]).toEqual([false, false]);
  await press('Undo, bring the notifications back');
  expect([shows('one title'), shows('two title')]).toEqual([true, true]);
  await settle(6000);
  expect(gone).toEqual([]);

  await press('Clear all');
  await act(async () => r!.update(<Now items={[n('one', 2), n('two')]} onOpened={() => {}} />));
  await settle(1500);
  expect([shows('one title'), shows('two title')]).toEqual([true, false]);
  await settle(3500);
  expect(gone).toEqual(['two']);

  await press('Clear all');
  act(() => r!.unmount());
  r = undefined;
  expect(gone).toEqual(['two', 'one']);
});

test('a code that has just come opens by itself, also out of a stack, and one tap copies it', async () => {
  const cc = jest.requireMock('../src/controlcenter/native').controlCenter;
  const copied: string[] = [];
  cc.copyText = (text: string) => copied.push(text);
  const n = (key: string, text: string, postTime: number) => ({ key, packageName: 'com.google.android.apps.messaging', appName: 'Messages', title: key, text, postTime, secret: false, clearable: true });
  const now = Date.now();
  await act(async () => {
    r = create(<Now items={[n('BANK', '482 913 is your OTP for Rs 1500.', now), n('Amma', 'Call me', now - 1000), n('OLD', 'OTP 7788', now - 3_600_000)]} onOpened={() => {}} />);
  });
  await press('Copy 482913');
  expect(copied).toEqual(['482913']);
  expect(shows('✓ Copied')).toBe(true);
  // The old one is no news any more: it waits in the stack.
  expect(shows('Copy 7788')).toBe(false);
  await press('Hide details of BANK');
  await settle(1200);
  expect(shows('Copy 482913')).toBe(false);
  delete cc.copyText;
});

test('clear all leaves a call and the music that is playing', async () => {
  const n = (packageName: string, clearable: boolean, action?: string) => ({
    key: packageName, packageName, title: packageName, text: '', postTime: 1, secret: false, clearable,
    actions: action ? [{ index: 0, title: action, reply: false }] : [],
  });
  expect(isLive(n('com.android.incallui', false), undefined)).toBe(true);
  expect(isLive(n('a.chat', false, 'Hang up'), undefined)).toBe(true);
  expect(isLive(n('a.music', false), 'a.music')).toBe(true);
  expect(isLive(n('a.music', false), undefined)).toBe(false);
  // A recording, a stopwatch or the way somewhere stands in the pill for as long as it goes on.
  expect(isLive(n('com.oplus.screenrecorder', false), undefined)).toBe(true);
  expect(isLive(n('com.google.android.apps.maps', false), undefined)).toBe(true);
  expect(isLive(n('com.oplus.screenrecorder', true), undefined)).toBe(false);
  expect(isLive(n('a.vpn', false), undefined)).toBe(false);
  expect(isLive(n('com.android.dialer', true), undefined)).toBe(false);
});

test('an alarm is never put away for a day: a swipe stops it with its own button, and one without any stays', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  const cc = jest.requireMock('../src/controlcenter/native').controlCenter;
  const n = (key: string, packageName: string, actions: string[] = [], more: object = {}) => ({
    key, packageName, appName: null, title: `${key} title`, text: '', postTime: 1, secret: false, clearable: false,
    actions: actions.map((title, index) => ({ index, title, reply: false })), ...more,
  });
  const list = [n('service', 'a.vpn'), n('medicine', 'a.health', ['Snooze', 'Dismiss']), n('task', 'com.my.todo'), n('loud', 'a.plain', ['Stop'], { rings: true })];
  expect(list.map(mayRing)).toEqual([false, true, true, true]);
  expect(mayRing({ ...list[1], clearable: true })).toBe(false);
  mockCalls.length = 0;
  cc.notificationAction = (key: string, index: number) => (mockCalls.push(['press', key, index]), true);
  kit.dismissNotification = () => {};
  await act(async () => {
    r = create(<Now items={list} onOpened={() => {}} />);
  });
  // The one that rings stands first, with its button in sight.
  const said = JSON.stringify(r!.toJSON());
  expect(said.indexOf('loud title')).toBeLessThan(said.indexOf('service title'));
  expect(shows('Stop')).toBe(true);
  expect(shows('Dismiss')).toBe(false);
  await press('Clear all');
  await settle(5000);
  expect(mockCalls).toEqual([['snooze', 'service', 1440]]);
  const swipe = (title: string) => {
    const card = r!.root.findAll((x) => x.props.accessibilityActions?.[0]?.name === 'clear' && JSON.stringify(x.props.children ?? '', (k, v) => (k === '_owner' ? undefined : v)).includes(title))[0];
    return act(async () => card.props.onAccessibilityAction({ nativeEvent: { actionName: 'clear' } }));
  };
  mockCalls.length = 0;
  await swipe('medicine title');
  await swipe('loud title');
  await swipe('task title');
  expect(mockCalls).toEqual([['press', 'medicine', 1], ['press', 'loud', 0]]);
  expect(shows('task title')).toBe(true);
  delete cc.notificationAction;
});

test('current notifications are grouped by app', () => {
  const n = (packageName: string, text: string) => ({ key: text, packageName, title: '', text, postTime: 1, secret: false, clearable: true });
  expect(byApp([n('a', 'one'), n('b', 'two'), n('a', 'three')]).map((g) => g.length)).toEqual([2, 1]);
});

test('an upward drag closes a centre only when its list has nothing more to show', () => {
  expect(isUp(5, -80)).toBe(true);
  expect(isUp(60, -80)).toBe(false);
  expect(isUp(0, 80)).toBe(false);
  expect(beganLow({ moveY: 500, dy: -200 }, 800)).toBe(true);
  expect(beganLow({ moveY: 400, dy: -200 }, 800)).toBe(false);
  expect(atEnd({ offset: 0, view: 800, content: 600 })).toBe(true);
  expect(atEnd({ offset: 0, view: 800, content: 2000 })).toBe(false);
  expect(atEnd({ offset: 1200, view: 800, content: 2000 })).toBe(true);
});

test('editing on the page: Cancel puts the shortcuts back, and a drag finds its place', async () => {
  await open();
  await hold();
  await press('Remove Wi-Fi');
  await press('Cancel');
  await hold();
  expect(shows('Touch and hold to move')).toBe(true);
  await press('Remove Wi-Fi');
  await press('Done');
  expect((store.get('settings') as { tiles: string[] }).tiles).not.toContain('wifi');
  const cell = { width: 80, height: 90 };
  expect(dropIndex(0, 170, 0, cell, 14)).toBe(2);
  expect(dropIndex(1, 0, 95, cell, 14)).toBe(5);
  expect(dropIndex(13, 400, 400, cell, 14)).toBe(13);
  expect(moveTo(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
});

test('editing begins with Cancel and Done, above everything else on the page', async () => {
  await open();
  await press('Edit controls');
  const seen = JSON.stringify(r!.toJSON());
  const places = ['"Cancel"', '"Done"', 'More settings', 'Glass strength:', 'Find a control or an app'].map((words) => seen.indexOf(words));
  expect(Math.min(...places)).toBeGreaterThan(0);
  expect(places).toEqual([...places].sort((a, b) => a - b));
});

test('Do not disturb has its violet sign only while it is on', async () => {
  const violet = () => r!.root.findAll((n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.backgroundColor === '#5E5CE6').length;
  const get = controlCenter!.getState;
  await open();
  expect(violet()).toBe(0);
  act(() => r!.unmount());
  controlCenter!.getState = () => ({ ...get(), dnd: true });
  try {
    await open();
    expect(violet()).toBe(1);
  } finally {
    controlCenter!.getState = get;
  }
});

test('every button and box of the Control Center stands on one grid', async () => {
  await open();
  await act(async () => r!.root.findAllByProps({ testID: 'controls-page' })[0].props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 298, height: 700 } } }));
  const width = (label: string) => {
    const n = r!.root.findAll((c) => typeof c.type === 'string' && c.props.accessibilityLabel === label)[0];
    return StyleSheet.flatten(n.props.style)?.width as number;
  };
  // Four columns with 14 between them; a tall bar and every round button are one column wide.
  const column = (298 - 3 * 14) / 4;
  for (const label of ['Brightness', 'Media volume']) expect(Math.abs(width(label) - column)).toBeLessThan(0.1);
  const round = r!.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button' && n.findAll((c) => typeof c.type === 'string' && Math.abs((StyleSheet.flatten(c.props.style)?.width as number) - column) < 0.1).length > 0);
  expect(round.length).toBeGreaterThanOrEqual(8);
});

test('an app opened from a centre comes over it: the page closes by itself only where nothing came', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  Object.assign(kit, {
    getNotifications: () => [{ key: 'one', packageName: 'one', appName: 'one', title: 'one title', text: '', postTime: 1, secret: false, clearable: true }],
    openNotification: () => true,
  });
  const before = AppState.currentState;
  for (const [state, times] of [['background', 0], ['active', 1]] as const) {
    AppState.currentState = state;
    const onClose = jest.fn();
    await act(async () => {
      r = create(<Panel kind="notifications" onClose={onClose} />);
    });
    await settle(1000);
    const card = r!.root.findAll((n) => n.props.accessibilityHint === 'Touch and hold for more' && typeof n.props.onPress === 'function')[0];
    await act(async () => card.props.onPress());
    await settle(500);
    expect(onClose).not.toHaveBeenCalled();
    await settle(3000);
    expect(onClose).toHaveBeenCalledTimes(times);
    act(() => r!.unmount());
  }
  AppState.currentState = before;
  kit.getNotifications = () => [];
});

test('the hotspot’s button says how it stands, where the phone tells', async () => {
  const get = controlCenter!.getState;
  const hint = () => r!.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Hotspot')[0].props;
  try {
    for (const [hotspot, words, lit] of [[undefined, 'Tap to switch', false], [true, 'On', true], [false, 'Off', false]] as const) {
      controlCenter!.getState = () => ({ ...get(), hotspot });
      await open();
      expect([hint().accessibilityHint, hint().accessibilityState.selected]).toEqual([words, lit]);
      act(() => r!.unmount());
    }
  } finally {
    controlCenter!.getState = get;
  }
});

test('something that runs on, with no button of its own, has no arrow: a tap opens it, touch and hold clears it', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  const opened = jest.fn(() => true);
  const was = kit.openNotification;
  kit.openNotification = opened;
  const left = jest.fn();
  const long = '“Screen recording” is running in the background';
  await act(async () => {
    r = create(<Now items={[{ key: 'k', packageName: 'a.recorder', appName: 'Recorder', title: long, text: 'Recording…', postTime: 1, secret: false, clearable: false }]} onOpened={left} />);
  });
  expect(r!.root.findAll((n) => String(n.props?.accessibilityLabel).startsWith('Show details'))).toEqual([]);
  const card = () => r!.root.findAll((n) => !!n.props?.onLongPress && !!n.props.onAccessibilityAction && typeof n.type !== 'string', { deep: false })[0].props;
  await act(async () => card().onPress());
  expect(opened).toHaveBeenCalledWith('k');
  expect(left).toHaveBeenCalled();
  await act(async () => card().onLongPress());
  expect(shows('Snooze 1 hour')).toBe(false);
  // The held one's own "Clear", not the button that clears all.
  await act(async () => r!.root.findAll((n) => n.props?.title === 'Clear')[0].props.onPress());
  // Hidden for a day, no later recording would be in the pill: it stays until it is over.
  expect(mockCalls.filter(([what]) => what === 'snooze')).toEqual([]);
  expect(shows(long)).toBe(true);
  kit.openNotification = was;
});

test('Snooze and the app’s own buttons are behind the arrow of a chat, and only its own behind that of a shop', async () => {
  const cc = controlCenter as unknown as { notificationAction?: () => boolean };
  cc.notificationAction = () => true;
  const n = (key: string, packageName: string, actions?: { index: number; title: string; reply: boolean }[]) => ({ key, packageName, appName: key, title: key, text: '', postTime: 1, secret: false, clearable: true, actions });
  await act(async () => {
    r = create(<Now items={[n('mum', 'com.whatsapp@10', [{ index: 0, title: 'Reply', reply: true }]), n('sale', 'a.shop', [{ index: 1000, title: 'Order now', reply: false }]), n('news', 'a.paper')]} onOpened={() => {}} />);
  });
  expect(r!.root.findAll((x) => x.props?.accessibilityLabel === 'Show details of news')).toEqual([]);
  await press('Show details of sale');
  expect([shows('Order now'), shows('Snooze 1 hour')]).toEqual([true, false]);
  await press('Show details of mum');
  expect([shows('Reply'), shows('Snooze 1 hour')]).toEqual([true, true]);
  delete cc.notificationAction;
});

test('where the phone side darkens what is behind a centre, the page does not do it a second time', async () => {
  const tints = jest.fn();
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  const was = kit.panelTint;
  kit.panelTint = tints;
  const dark = () => r!.root.findAll((n) => typeof n.type === 'string' && String(StyleSheet.flatten(n.props.style)?.backgroundColor).startsWith('rgba(38,24,36,0.5')).length;
  for (const ground of [false, true]) {
    tints.mockClear();
    await act(async () => void (r = create(<Panel kind="controls" onClose={() => {}} blurred ground={ground} />)));
    expect([dark(), tints.mock.calls.length > 0]).toEqual(ground ? [0, false] : [1, true]);
    act(() => r!.unmount());
  }
  kit.panelTint = was;
});

test('every button and both bars have their name under them, short enough for one line', async () => {
  await open();
  const under = r!.root.findAll((n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.marginTop === 5 && typeof n.props.children === 'string').map((n) => n.props.children as string);
  for (const name of ['Flight mode', 'Wi-Fi', 'More', 'Ring', 'Torch', 'Brightness', 'Volume']) expect(under).toContain(name);
  // As many names as there are round buttons, the group of small signs and the two bars.
  const rounds = r!.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button' && n.findAll((c) => under.includes(c.props.children as string)).length > 0);
  expect(under.length).toBe(rounds.length + 2);
  for (const { id, name } of CONTROLS) expect([id, underName(id, name).length <= 14]).toEqual([id, true]);
});
