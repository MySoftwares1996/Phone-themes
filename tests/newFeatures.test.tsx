// Save and restore, resting an app, asking before a call, the emergency card, speaking a search and large text.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { shared as mockFake } from './helpers';

const mockCalls: string[] = [];
let mockCallPlaced = true;
const mockSaved: { name: string; text: string }[] = [];
let mockPicked: string | null = null;
const mockReload = jest.fn(async () => {});
const mockOpen = jest.fn();
const mockSpeech = jest.fn();

jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const base: Record<string, unknown> = {
    ...shared.kit,
    placeCall: (n: string) => {
      mockCalls.push(n);
      return mockCallPlaced;
    },
    getAppIconAsync: async () => '',
    getAppIcon: () => null,
    openAppFrom: undefined,
  };
  return { LauncherKit: new Proxy(base, { get: (t, n: string) => (n in t ? t[n] : () => null) }) };
});
jest.mock('../src/support/files', () => ({
  saveTextFile: async (name: string, text: string) => {
    mockSaved.push({ name, text });
    return { folder: 'Documents' };
  },
  pickTextFile: async () => mockPicked,
  pickFolder: async () => ({ uri: 'content://tree/Documents', name: 'Documents' }),
}));
// The backup folder picked once: what goes into it is kept here.
jest.mock('../src/support/backupFolder', () => ({
  NAME_START: 'Phone Themes backup',
  writeBackup: (_folder: string, name: string, text: string) => void mockSaved.push({ name, text }),
  listBackups: () => [],
  keepNewest: () => 0,
  readBackup: async () => '',
}));
jest.mock('expo-updates', () => ({ reloadAsync: () => mockReload() }));
jest.mock('expo-intent-launcher', () => ({
  openApplication: (p: string) => mockOpen(p),
  startActivityAsync: (...args: unknown[]) => mockSpeech(...args),
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaInsetsContext: require('react').createContext(null),
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
    SafeAreaView: (p: object) => <View {...p} />,
  };
});

import { Linking } from 'react-native';
import { ConfirmDialog } from '../src/components/ConfirmDialog';
import { EmergencySettings } from '../src/components/help/emergency';
import { SaveRestore } from '../src/components/help/saveRestore';
import { openApp } from '../src/components/InstalledAppIcon';
import { SearchScreen } from '../src/components/SearchScreen';
import { closeConfirm } from '../src/confirm';
import { CARD_TEXT_CAP, Text, TextCap } from '../src/design/systemFont';
import { EmergencyCard } from '../src/lockscreen/EmergencyCard';
import { restApp, restChoices, restOf, wakeApp } from '../src/rest';
import { readHomeOptions } from '../src/settings/homeOptions';
import { applyBackup, makeBackup, readBackup, summaryOf } from '../src/support/backup';

const store = mockFake.store;
const mounted: ReactTestRenderer[] = [];
function show(node: React.ReactElement) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(node);
  });
  mounted.push(r);
  return r;
}
const press = async (r: ReactTestRenderer, label: string) => {
  const found = r.root.findAll((n) => typeof n.props?.onPress === 'function' && n.props.accessibilityLabel === label);
  await act(async () => {
    found[0].props.onPress();
  });
};
const words = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
/** A Settings row has no label of its own: press the one holding this title. */
const pressRow = async (r: ReactTestRenderer, title: string) => {
  const { Row } = require('../src/components/help/ui');
  await act(async () => r.root.findAllByType(Row).find((n) => n.props?.title === title)!.props.onPress());
};

beforeEach(() => {
  store.clear();
  mockCalls.length = 0;
  mockSaved.length = 0;
  mockPicked = null;
  mockCallPlaced = true;
  mockReload.mockClear();
  mockOpen.mockClear();
  mockSpeech.mockReset();
});
afterEach(() => {
  act(() => {
    closeConfirm();
    mounted.splice(0).forEach((r) => r.unmount());
  });
});

const fill = () => {
  store.set(
    'homeWidgets',
    JSON.stringify([
      { id: 'n1', type: 'notes', size: 'medium' },
      { id: 'c1', type: 'countdown', size: 'small' },
      { id: 'a1', type: 'android', size: 'medium', hostId: 7 },
    ]),
  );
  store.set('note:n1', JSON.stringify('milk'));
  store.set('note:c1', JSON.stringify({ title: 'Trip', date: '2027-01-02' }));
  store.set('weightLog', JSON.stringify([{ day: '2026-12-01', kg: 70 }]));
  store.set('launcherSettings', JSON.stringify({ version: 13, columns: 4, photo: 'file:///mine.jpg' }));
  store.set('lockStyle', JSON.stringify({ wallpaper: 'photo', photo: 'file:///lock.jpg' }));
  store.set('lockScreenOn', 'on');
  store.set('installedAppsCache', '[]');
};

test('a saved file brings the same things back, and leaves out what only this install has', () => {
  fill();
  const file = makeBackup(new Date(2026, 11, 24));
  expect(file.data.installedAppsCache).toBeUndefined();
  expect(file.data.homeWidgets).not.toContain('android');
  expect(file.data.launcherSettings).not.toContain('mine.jpg');
  expect(file.data.lockStyle).not.toContain('lock.jpg');
  expect(JSON.parse(file.data.lockStyle)).toEqual({ wallpaper: 'photo', photo: '' });
  expect(summaryOf(file)).toBe('1 note, 1 countdown, 1 weight, 2 widgets');

  const read = readBackup(JSON.stringify(file))!;
  store.clear();
  applyBackup(read);
  expect(store.get('note:n1')).toBe(JSON.stringify('milk'));
  expect(store.get('weightLog')).toContain('70');
  expect(JSON.parse(store.get('launcherSettings')!).columns).toBe(4);
  expect(store.get('lockScreenOn')).toBe('on');
  expect(JSON.parse(store.get('homeWidgets')!).map((w: { id: string }) => w.id)).toEqual(['n1', 'c1']);
});

test('restoring keeps the widgets of other apps, the chosen photo, and what the file does not have', () => {
  fill();
  store.delete('weightLog');
  const file = makeBackup(new Date());
  store.set('note:n2', JSON.stringify('later'));
  store.set('homeWidgets', JSON.stringify([{ id: 'n2', type: 'notes', size: 'medium' }, { id: 'a1', type: 'android', size: 'medium', hostId: 7 }]));
  store.set('worldCities', '["Europe/London"]');
  store.set('weightLog', '[{"day":"2026-12-02","kg":71}]');
  store.set('emergencyCard', '{"on":true,"name":"Test"}');
  applyBackup(file);
  expect(JSON.parse(store.get('launcherSettings')!).photo).toBe('file:///mine.jpg');
  expect(store.get('note:n1')).toBe(JSON.stringify('milk'));
  expect(store.get('note:n2')).toBe(JSON.stringify('later'));
  expect(store.get('worldCities')).toContain('London');
  expect(store.get('weightLog')).toContain('71');
  expect(store.get('emergencyCard')).toContain('Test');
  // The note written since the save is still on a screen, after the restored ones; so is the other app's widget.
  const layout = () => (JSON.parse(store.get('homeWidgets')!) as { id: string; page?: number }[]).map((w) => `${w.id}:${w.page ?? 0}`);
  expect(layout()).toEqual(['n1:0', 'c1:0', 'n2:1', 'a1:1']);
  applyBackup(file);
  expect(layout()).toEqual(['n1:0', 'c1:0', 'n2:1', 'a1:1']);
});

test('a note typed into a restored widget stays when the file has none for it', () => {
  fill();
  store.set('note:n1', '');
  const file = makeBackup(new Date());
  store.set('note:n1', JSON.stringify('typed later'));
  applyBackup(file);
  expect(store.get('note:n1')).toBe(JSON.stringify('typed later'));
});

test('a damaged or foreign file is refused', () => {
  fill();
  const good = makeBackup(new Date());
  const bad = (data: unknown) => readBackup(JSON.stringify({ ...good, data }));
  expect(readBackup('')).toBeNull();
  expect(readBackup('not a file')).toBeNull();
  expect(readBackup('{"app":"other"}')).toBeNull();
  expect(readBackup(JSON.stringify(good).slice(0, -20))).toBeNull();
  expect(readBackup(JSON.stringify({ ...good, version: 2 }))).toBeNull();
  expect(bad({ ...good.data, weightLog: '{"a":1}' })).toBeNull();
  expect(bad({ ...good.data, lockScreenOn: 'yes' })).toBeNull();
  expect(bad({ ...good.data, lastJsError: 'x' })).toBeNull();
  expect(bad({ ...good.data, homeWidgets: '[{"id":1}]' })).toBeNull();
  expect(bad({ ...good.data, 'note:n1': '{' })).toBeNull();
});

test('Backup and Restore lets a person choose before it replaces anything, and a bad file changes nothing', async () => {
  fill();
  const r = show(
    <>
      <SaveRestore />
      <ConfirmDialog />
    </>,
  );
  await pressRow(r, 'Back up now');
  expect(mockSaved[0].name).toMatch(/^Phone Themes backup \d{4}-\d{2}-\d{2} \d{4}\.json$/);
  expect(words(r)).toContain('Documents');
  expect(store.get('lastSaved')).toBeTruthy();

  store.set('note:n1', JSON.stringify('changed'));
  mockPicked = 'rubbish';
  await pressRow(r, 'Restore from file…');
  expect(words(r)).toContain('That file cannot be used');
  expect(store.get('note:n1')).toBe(JSON.stringify('changed'));

  mockPicked = mockSaved[0].text;
  await pressRow(r, 'Restore from file…');
  expect(words(r)).toContain('Choose what comes back');
  expect(store.get('note:n1')).toBe(JSON.stringify('changed'));
  await act(async () => r.root.findAll((n) => typeof n.props?.onPress === 'function' && /^Restore \d+ of \d+$/.test(String(n.props.accessibilityLabel ?? '')))[0].props.onPress());
  expect(store.get('note:n1')).toBe(JSON.stringify('milk'));
  expect(words(r)).toContain('Not restored');
  await press(r, 'Restart the theme');
  expect(mockReload).toHaveBeenCalled();
});

test('a resting app is asked about before it opens, until its time is up', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 24, 10, 0) });
  const r = show(<ConfirmDialog />);
  restApp('com.chat', 'Chat', Date.now() + 3600_000);
  await act(async () => openApp('com.chat'));
  expect(mockOpen).not.toHaveBeenCalled();
  expect(words(r)).toContain('Chat is resting');
  await press(r, 'Open anyway');
  expect(mockOpen).toHaveBeenCalledWith('com.chat');

  jest.setSystemTime(new Date(2026, 11, 24, 11, 1));
  mockOpen.mockClear();
  await act(async () => openApp('com.chat'));
  expect(mockOpen).toHaveBeenCalledWith('com.chat');
  wakeApp('com.chat');
  expect(restOf('com.chat')).toBeUndefined();
  jest.useRealTimers();
});

test('the choices for resting an app follow the time of day', () => {
  const at = (hour: number) => restChoices(new Date(2026, 11, 24, hour, 0)).map((c) => c.label);
  expect(at(10)).toEqual(['For 1 hour', 'Until 6 pm', 'Until tomorrow morning']);
  expect(at(19)).toEqual(['For 1 hour', 'Until tomorrow morning']);
  expect(at(2)).toEqual(['For 1 hour', 'Until 6 pm', 'Until morning']);
});

test('asking before a call is on unless switched off', () => {
  expect(readHomeOptions({}).askBeforeCalling).toBe(true);
  expect(readHomeOptions({ askBeforeCalling: false }).askBeforeCalling).toBe(false);
});

test('the emergency card shows only when turned on, and calls its contact', async () => {
  const off = show(<EmergencyCard top={0} onDialPad={() => {}} />);
  expect(off.toJSON()).toBeNull();

  const settings = show(<EmergencySettings />);
  await press(settings, 'Emergency card');
  const type = (label: string, v: string) =>
    act(() => settings.root.findAll((n) => n.props?.accessibilityLabel === label && !!n.props.onChangeText)[0].props.onChangeText(v));
  type('Who to call', 'Asha');
  type('Their number', '+91 90000 00000');

  const dialPad = jest.fn();
  const lock = show(<EmergencyCard top={0} onDialPad={dialPad} />);
  expect(words(lock)).not.toContain('Asha');
  await press(lock, 'Emergency card');
  expect(words(lock)).toContain('Asha');
  expect(mockCalls).toEqual([]);
  await press(lock, 'Call Asha');
  expect(mockCalls).toEqual(['+919000000000']);
  expect(dialPad).not.toHaveBeenCalled();
  // A phone that will not place the call itself leaves its dial pad behind the lock.
  mockCallPlaced = false;
  await press(lock, 'Call Asha');
  expect(dialPad).toHaveBeenCalled();
});

test('what is said goes into the search field', async () => {
  mockSpeech.mockResolvedValue({ resultCode: -1, extra: { 'android.speech.extra.RESULTS': ['open camera'] } });
  const r = show(<SearchScreen apps={[]} onClose={() => {}} onOpened={() => {}} onSettings={() => {}} />);
  await press(r, 'Speak to search');
  const field = () => r.root.findAll((n) => typeof n.props?.onChangeText === 'function')[0];
  expect(field().props.value).toBe('camera');
  // Backing out of the speech box leaves the field alone.
  mockSpeech.mockResolvedValue({ resultCode: 0 });
  await press(r, 'Speak to search');
  expect(field().props.value).toBe('camera');
});

test('search offers the Play Store only for an app that is not on the phone', async () => {
  const opened = jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('no store app')).mockResolvedValue(undefined);
  const r = show(<SearchScreen apps={[{ packageName: 'a.maps', label: 'Maps' }] as never} onClose={() => {}} onOpened={() => {}} onSettings={() => {}} />);
  const typed = (text: string) => act(() => r.root.findAll((n) => typeof n.props?.onChangeText === 'function')[0].props.onChangeText(text));
  const offered = () => JSON.stringify(r.toJSON()).includes('Play Store');
  typed('map');
  expect(offered()).toBe(false);
  typed('zomato');
  expect(offered()).toBe(true);
  await act(async () => r.root.findAll((n) => typeof n.props?.onPress === 'function' && n.findAll((c) => Array.isArray(c.props?.children) && c.props.children.includes('” from the Play Store')).length > 0).at(-1)!.props.onPress());
  // No Play Store app: its web page instead.
  expect(opened.mock.calls.map((c) => c[0])).toEqual(['market://search?q=zomato&c=apps', 'https://play.google.com/store/search?q=zomato&c=apps']);
  opened.mockRestore();
});

test('large text grows only so far on a widget or the lock screen', () => {
  const r = show(
    <TextCap.Provider value={CARD_TEXT_CAP}>
      <Text>a</Text>
    </TextCap.Provider>,
  );
  expect(words(r)).toContain(`"maxFontSizeMultiplier":${CARD_TEXT_CAP}`);
  expect(words(show(<Text>a</Text>))).not.toContain('maxFontSizeMultiplier');
});
