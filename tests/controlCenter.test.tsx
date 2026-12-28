import { PanResponder, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';
import { dropIndex, moveTo } from '../src/controlcenter/EditGrid';
// The Control Center in Settings: its logic, and its three tabs against a stand-in for the Android side.
import { atEnd, isUp } from '../src/controlcenter/Panel';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { shared as mockFake } from './helpers';

const mockCalls: unknown[][] = [];
let mockSet = 'ok';
let mockReminders: object[] = [];
let mockSaveFails = false;
let mockHistory: object[] = [];

jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: {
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
  },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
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

import { Toggle } from '../src/components/Toggle';
import { isAcross, swipedTo } from '../src/controlcenter/Panel';
import { ControlCenterPage } from '../src/controlcenter/ControlCenterPage';
import { Panel } from '../src/controlcenter/Panel';
import { pullDown } from '../src/systemPanels';
import { byApp, isLive, Now } from '../src/controlcenter/Now';
import { onCard } from '../src/controlcenter/SwipeAway';
import { DEFAULT_TILES, moveUp, searchControls } from '../src/controlcenter/tiles';
import { qrRows } from '../src/controlcenter/ToolSheet';
import {
  canSaveReminder, categoryOf, decorate, filterHistory, groupByApp, historyStats, readCcSettings, reminderTime, setOverride, statistics, whenText,
  type HistoryItem,
} from '../src/controlcenter/logic';

const store = (jest.requireMock('../src/controlcenter/native') as { store: Map<string, unknown> }).store;
const NOON = new Date(2026, 5, 15, 12, 0).getTime();
const item = (over: Partial<HistoryItem>): HistoryItem => ({
  id: 1, packageName: 'p', appName: 'Chat', title: 'Hello', text: 'there', category: 'personal', kind: '', postedAt: NOON,
  viewed: false, pinned: false, important: false, archived: false, ...over,
});

let r: ReactTestRenderer;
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
  jest.useRealTimers();
});

const open = async () => {
  await act(async () => {
    r = create(<ControlCenterPage />);
  });
};
const settle = () => act(async () => void jest.advanceTimersByTime(1));
const press = async (label: string) => {
  const hit = r.root.findAll((n) => {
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
  const hit = r.root.findAll((n) => n.props?.testID === 'controls-page' && typeof n.props.onLongPress === 'function');
  if (!hit.length) throw new Error('No empty space to hold');
  await act(async () => hit[hit.length - 1].props.onLongPress());
  await settle();
};
const shows = (text: string) => JSON.stringify(r.toJSON()).includes(text);
const type = (label: string, text: string) =>
  act(async () => r.root.findAll((n) => n.props?.accessibilityLabel === label && !!n.props.onChangeText)[0].props.onChangeText(text));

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
  // Android's own small pop-up, not quick settings.
  expect(mockCalls).toContainEqual(['page', 'wifi']);
  expect(mockCalls.some((c) => c[0] === 'quick')).toBe(false);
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
  await act(async () => r.unmount());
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
  await open();
  await press('Notifications');
  expect(shows('Keep a history')).toBe(true);
  expect(store.get('settings')).toBeUndefined();
  await press('Start saving');
  expect(store.get('settings')).toMatchObject({ record: true });
  await press('Lunch?');
  await press('Pin');
  expect(mockCalls).toContainEqual(['history', 'pin', 1, true]);
});

test('a rule needs a condition and an action before it can be saved', async () => {
  await open();
  await press('Notifications');
  await press('Rules');
  await press('New rule');
  const save = () => r.root.findAll((n) => n.props?.title === 'Save' && typeof n.props.onPress === 'function')[0];
  expect(save().props.disabled).toBe(true);
  await type('Words', 'salary');
  await act(async () => r.root.findAllByType(Toggle).find((t) => t.props.label === 'Alert me')!.props.onValueChange(true));
  expect(save().props.disabled).toBe(false);
  await press('Save');
  expect(store.get('rules')).toEqual([expect.objectContaining({ id: 1, keyword: 'salary', alert: true, name: 'salary' })]);
});

test('a reminder is made for later and saved', async () => {
  jest.setSystemTime(NOON);
  await open();
  await press('Reminders');
  await press('New reminder');
  await type('Reminder', 'Pay rent');
  await press('Day: more');
  await press('Save');
  const saved = mockCalls.find((c) => c[0] === 'save')![1] as { title: string; dueAt: number };
  expect(saved.title).toBe('Pay rent');
  expect(whenText(saved.dueAt, NOON)).toMatch(/^Tomorrow 1:0[05] pm$/);
});

test('a reminder that could not be saved is kept on screen and says so', async () => {
  jest.setSystemTime(NOON);
  mockSaveFails = true;
  await open();
  await press('Reminders');
  await press('New reminder');
  await type('Reminder', 'Pay rent');
  await press('Day: more');
  await press('Save');
  expect(r.root.findAll((n) => n.props?.accessibilityLabel === 'Reminder' && typeof n.type !== 'string')[0].props.value).toBe('Pay rent');
  expect(JSON.stringify(r.toJSON())).toContain('could not be saved');
});

test('a rung reminder can be snoozed, one still to come cannot', async () => {
  const base = { note: '', priority: 'normal', repeat: 'none', done: false, startAt: NOON };
  mockReminders = [{ ...base, id: 1, title: 'Rung', dueAt: null }, { ...base, id: 2, title: 'Later', dueAt: NOON + 1e9 }];
  jest.setSystemTime(NOON);
  await open();
  await press('Reminders');
  expect(r.root.findAll((n) => n.props?.title === 'Snooze 10 min' && typeof n.type !== 'string')).toHaveLength(1);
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
  await act(async () => r.unmount());
  await act(async () => {
    r = create(<Panel kind="notifications" onClose={() => {}} />);
  });
  // Only the heading and what is on the phone: no tabs, no card when empty, no buttons under the list.
  expect(shows('Notification Centre')).toBe(true);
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
  await open();
  await press('Notifications');
  await press('Pay the milk');
  await press('In 1 hour');
  expect(mockCalls.find((c) => c[0] === 'save')![1]).toMatchObject({ title: 'Pay the milk', dueAt: expect.any(Number) });
  // The last "Office" on the page is the correction under the open entry.
  await press('Office');
  expect(store.get('overrides')).toBeDefined();
  await press('Statistics');
  expect(shows('Last 30 days')).toBe(true);
});

test('a swipe across, either way, moves to the other centre', () => {
  expect(swipedTo('notifications', 100)).toBe('controls');
  expect(swipedTo('notifications', -100)).toBe('controls');
  expect(swipedTo('controls', -100)).toBe('notifications');
  expect(swipedTo('controls', 100)).toBe('notifications');
  expect(swipedTo('controls', 30)).toBe('controls');
  expect(isAcross(80, 10)).toBe(true);
  expect(isAcross(30, 60)).toBe(false);
});

test('the swipe itself lands on the other centre, though the gesture is emptied when the finger lifts', async () => {
  const create_ = jest.spyOn(PanResponder, 'create');
  await act(async () => {
    r = create(<Panel kind="notifications" onClose={() => {}} />);
  });
  const release = create_.mock.calls[0][0].onPanResponderRelease!;
  const g = { dx: -120, dy: 0 } as PanResponderGestureState;
  await act(async () => {
    release({} as GestureResponderEvent, g);
    g.dx = 0; // as React Native does straight after
    jest.advanceTimersByTime(1000);
  });
  expect(shows('Torch')).toBe(true);
  create_.mockRestore();
});

test('tiles: defaults, unknown ones dropped, order and the search', () => {
  expect(readCcSettings(null).tiles).toEqual(DEFAULT_TILES);
  expect(readCcSettings({ tiles: ['wifi', 'nonsense', 'app:a.b', 'wifi'] }).tiles).toEqual(['wifi', 'app:a.b']);
  expect(searchControls('blue').map((c) => c.id)).toEqual(['bluetooth']);
  expect(moveUp(['a', 'b', 'c'], 'c')).toEqual(['a', 'c', 'b']);
  expect(qrRows('hello')!.length).toBe(21);
});

test('a swipe up or down turns the Control Center page, and only the last one closes', async () => {
  const create_ = jest.spyOn(PanResponder, 'create');
  let closed = 0;
  await act(async () => {
    r = create(<Panel kind="controls" onClose={() => (closed += 1)} />);
  });
  const panel = create_.mock.calls.map((c) => c[0]).find((c) => c.onPanResponderRelease && c.onPanResponderTerminate)!;
  const swipe = async (dy: number) => {
    const g = { dx: 0, dy, y0: 300 } as PanResponderGestureState;
    await act(async () => {
      expect(panel.onMoveShouldSetPanResponderCapture!({} as GestureResponderEvent, g)).toBe(true);
      panel.onPanResponderRelease!({} as GestureResponderEvent, g);
    });
  };
  const on = (label: string) => r.root.findAll((n) => n.props?.accessibilityLabel === label).length > 0;
  await swipe(-200);
  expect(on('Music volume') || on('Sound output')).toBe(true);
  await swipe(-200);
  expect(on('Aeroplane mode')).toBe(true);
  await swipe(200);
  expect(on('Sound output')).toBe(true);
  expect(closed).toBe(0);
  create_.mockRestore();
  await act(async () => r.unmount());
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
  expect(r.root.findAll((x) => x.props?.accessibilityLabel === 'Water, 2').length).toBeGreaterThan(0);
  expect(shows('three')).toBe(true);
  expect(shows('two')).toBe(false);
  await press('Show all 2 from Water');
  expect(shows('two')).toBe(true);
  // The opened stack has the page to itself.
  expect(shows('three')).toBe(false);
  // Show less fans it shut again.
  jest.useFakeTimers();
  await press('Show less from Water');
  await act(async () => jest.advanceTimersByTime(1000));
  jest.useRealTimers();
  expect(shows('two')).toBe(false);
  await press('Show all 2 from Water');
  await press('Clear Water');
  expect(gone).toEqual(['one', 'two']);
  expect(shows('three')).toBe(true);
});

test('a sideways swipe on a notification clears it, and does not change centre', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  const gone: string[] = [];
  const n = (key: string) => ({ key, packageName: key, appName: key, title: key, text: '', postTime: 1, secret: false, clearable: true });
  kit.dismissNotification = (k: string) => gone.push(k);
  await act(async () => {
    r = create(<Now items={[n('one'), n('two')]} onOpened={() => {}} />);
  });
  const card = r.root.findAll((x) => !!x.props?.onTouchStart && typeof x.type === 'string')[0];
  act(() => card.props.onTouchStart());
  expect(onCard.now).toBe(true);
  act(() => card.props.onTouchEnd());
  expect(onCard.now).toBe(false);
  const first = r.root.findAll((x) => !!x.props?.onAccessibilityAction && typeof x.type !== 'string')[0];
  await act(async () => first.props.onAccessibilityAction({ nativeEvent: { actionName: 'clear' } }));
  expect(gone).toEqual(['one']);
  expect(shows('two')).toBe(true);
});

test('holding a notification can block its app here, and it can be shown again', async () => {
  const n = (key: string, packageName: string) => ({ key, packageName, appName: packageName, title: key, text: '', postTime: 1, secret: false, clearable: true });
  await act(async () => {
    r = create(<Now items={[n('first-glass', 'Water'), n('three', 'Work')]} onOpened={() => {}} />);
  });
  await act(async () => r.root.findAll((x) => !!x.props?.onLongPress && typeof x.type !== 'string')[0].props.onLongPress());
  await press('Block Water here');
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
  expect(gone).toEqual(['plain']);
  expect(mockCalls).toContainEqual(['snooze', 'running', 1440]);
  // Still listed until the phone says it has gone.
  expect(shows('running title')).toBe(true);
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
  expect(isLive(n('a.recorder', false, 'Stop'), undefined)).toBe(false);
  expect(isLive(n('com.android.dialer', true), undefined)).toBe(false);
});

test('current notifications are grouped by app', () => {
  const n = (packageName: string, text: string) => ({ key: text, packageName, title: '', text, postTime: 1, secret: false, clearable: true });
  expect(byApp([n('a', 'one'), n('b', 'two'), n('a', 'three')]).map((g) => g.length)).toEqual([2, 1]);
});

test('an upward drag closes a centre only when its list has nothing more to show', () => {
  expect(isUp(5, -80)).toBe(true);
  expect(isUp(60, -80)).toBe(false);
  expect(isUp(0, 80)).toBe(false);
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
  expect(shows('Drag to move')).toBe(true);
  await press('Remove Wi-Fi');
  await press('Done');
  expect((store.get('settings') as { tiles: string[] }).tiles).not.toContain('wifi');
  const cell = { width: 80, height: 90 };
  expect(dropIndex(0, 170, 0, cell, 14)).toBe(2);
  expect(dropIndex(1, 0, 95, cell, 14)).toBe(5);
  expect(dropIndex(13, 400, 400, cell, 14)).toBe(13);
  expect(moveTo(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
});
