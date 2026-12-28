// Every page of Settings opens, and its choices are saved.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { shared as mockFake } from './helpers';

// Animations do not run to their end under the test renderer, so a slide finishes at once here.
jest.mock('../src/design/slide', () => ({
  slide: (value: { setValue: (v: number) => void }, to: number, done?: () => void) => {
    value.setValue(to);
    done?.();
  },
}));

jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const base: Record<string, unknown> = {
    ...shared.kit,
    getPhoneStatus: () => ({ batteryLevel: 50, charging: false, darkTheme: false }),
    getInstalledAppsAsync: async () => [{ packageName: 'p', label: 'Chat' }],
    getDefaultAppsAsync: async () => ({ phone: null, messages: null, browser: null, camera: null }),
    getAppIconAsync: async () => '',
    supportsLockScreen: () => true,
  };
  return { LauncherKit: new Proxy(base, { get: (t, n: string) => (n in t ? t[n] : () => null) }) };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
    SafeAreaView: (p: object) => <View {...p} />,
  };
});

import { runBackLayer } from '../src/backStack';
import { HelpSheet } from '../src/components/HelpSheet';
import { Row } from '../src/components/help/ui';
import { Segmented } from '../src/components/Segmented';
import { Toggle } from '../src/components/Toggle';
import { LauncherSettingsProvider } from '../src/settings/LauncherSettings';

const updates = { isUpdatePending: false, readyDate: null, apply: () => {}, check: async () => {}, status: 'idle' } as never;
let r: ReactTestRenderer;

beforeEach(() => mockFake.store.clear());
afterEach(() => act(() => r.unmount()));

const open = async () => {
  await act(async () => {
    r = create(
      <LauncherSettingsProvider>
        <HelpSheet visible updates={updates} onAddWidgets={() => {}} />
      </LauncherSettingsProvider>,
    );
  });
};
// A row on a page, or a round button or pill on the board, by its name.
const press = (title: string) =>
  r.root.findAllByType(Row).find((n) => n.props.title === title)?.props.onPress ??
  r.root.findAll((n) => n.props?.accessibilityLabel === title && typeof n.props.onPress === 'function')[0]?.props.onPress;
const tap = (title: string) => act(async () => press(title)());
const back = () =>
  act(async () => r.root.findAll((n) => n.props?.accessibilityLabel === 'Back' && !!n.props.onPress)[0].props.onPress());
const flip = (label: string) =>
  act(async () => {
    const toggle = r.root.findAllByType(Toggle).find((n) => n.props.label === label);
    // On the first page the switches are tiles.
    if (toggle) toggle.props.onValueChange(!toggle.props.value);
    else press(label)();
  });

test('each page opens from the first one and comes back', async () => {
  await open();
  for (const [title, header] of [['Themes', 'Themes'], ['Home screen', 'Home screen'], ['Customize lock screen', 'Lock screen'], ['Phone check', 'Phone check'], ['Save and restore', 'Save and restore']]) {
    await tap(title);
    expect(r.root.findAll((n) => n.props?.accessibilityRole === 'header' && n.props.children === header).length).toBeGreaterThan(0);
    await back();
  }
});

test('the home screen choices open and are saved', async () => {
  await open();
  await tap('Home screen');
  for (const title of ['Icons', 'Circle', 'Look', 'Classic font', 'Apps']) await tap(title);
  await flip('Ask before calling');
  await flip('Suggestions');
  await flip('Work screen');
  await flip('Saturday too');
  await flip('Search bar');
  const saved = JSON.parse(mockFake.store.get('launcherSettings')!);
  expect(saved).toMatchObject({ askBeforeCalling: false, suggestions: true, workScreen: true, workSaturday: true, searchBar: false });
});

test('Back clears a search before it closes Settings', async () => {
  await open();
  const box = () => r.root.findAll((n) => n.props?.accessibilityLabel === 'Search settings' && !!n.props.onChangeText)[0];
  await act(async () => box().props.onChangeText('bank'));
  let used = false;
  await act(async () => {
    used = runBackLayer();
  });
  expect(used).toBe(true);
  expect(box().props.value).toBe('');
});

test('the board chooses light or dark', async () => {
  await open();
  await act(async () => r.root.findAllByType(Segmented)[0].props.onChange('dark'));
  expect(mockFake.store.get('themeMode')).toBe('dark');
});

test('the notification options are saved', async () => {
  const { loadNc } = require('../src/controlcenter/NcLook');
  const { NotificationOptions } = require('../src/components/help/alerts');
  await act(async () => {
    r = create(<NotificationOptions />);
  });
  await flip('Large clock');
  await flip('Stack by app');
  expect(loadNc()).toMatchObject({ clock: 64, stack: false });
});

test('whole parts of the app are switched off from the board', async () => {
  await open();
  await flip('App drawer');
  await tap('Customize lock screen');
  await flip('Lock screen');
  expect(JSON.parse(mockFake.store.get('launcherSettings')!).appDrawer).toBe(false);
});
