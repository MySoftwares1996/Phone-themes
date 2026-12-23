import { act, create } from 'react-test-renderer';

jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const kit = new Proxy(shared.kit, {
    get: (target: any, name: string) => (name in target ? target[name] : () => null),
  });
  return { LauncherKit: kit };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: any) => children,
}));

jest.mock('../src/widgets/useWidgetData', () => ({
  describeWeather: () => ({ label: 'Cloudy' }),
  useWeather: () => ({ state: { kind: 'unavailable' } }),
  useNextEvent: () => ({ state: { kind: 'loading' } }),
  useNowPlaying: () => ({ playing: null }),
}));

import { LockScreen } from '../src/lockscreen/LockScreen';
import { applyLook, DEFAULT_LOCK, LOOKS } from '../src/lockscreen/config';
import { LauncherSettingsProvider } from '../src/settings/LauncherSettings';

const texts = (node: any): string[] => {
  const out: string[] = [];
  const walk = (n: any) => {
    if (typeof n === 'string') out.push(n);
    else if (n && n.children) n.children.forEach(walk);
  };
  walk(node);
  return out;
};

test.each(LOOKS.map((l) => [l.id, l] as const))('the %s look draws on the lock screen without errors', (_id, look) => {
  const config = applyLook(DEFAULT_LOCK, look);
  let tree!: ReturnType<typeof create>;
  const err = jest.spyOn(console, 'error').mockImplementation(() => {});
  act(() => {
    tree = create(
      <LauncherSettingsProvider>
        <LockScreen config={config} preview />
      </LauncherSettingsProvider>,
    );
  });
  const all = texts(tree.toJSON()).join(' ');
  expect(err).not.toHaveBeenCalled();
  err.mockRestore();
  if (look.id === 'terminal') expect(all).toContain('$ now');
  if (look.id === 'editorial') expect(all).toMatch(/[A-Z]{4,}/);
  act(() => tree.unmount());
});

import { LockEditor, openLockEditor } from '../src/lockscreen/LockEditor';
import { useLauncherSettings, type LauncherSettings } from '../src/settings/LauncherSettings';

const isPressable = (n: any) => (n.type?.displayName ?? n.type?.name) === 'Pressable';
let seen: LauncherSettings;
function Probe() {
  seen = useLauncherSettings().settings;
  return null;
}

test('the editor opens on the gallery; picking a look applies it, saving keeps it, widgets enforce the limit of four', () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <LauncherSettingsProvider>
        <Probe />
        <LockEditor />
      </LauncherSettingsProvider>,
    );
  });
  act(() => openLockEditor());
  const press = (label: string | RegExp) => {
    const hit = tree.root.findAll(
      (n) => isPressable(n) && typeof n.props.accessibilityLabel === 'string' && (label instanceof RegExp ? label.test(n.props.accessibilityLabel) : n.props.accessibilityLabel === label),
    )[0];
    expect(hit).toBeDefined();
    act(() => hit.props.onPress());
  };
  press(/^Poster\./);
  expect(seen.lock.look).toBe('poster');
  expect(seen.lock.style).toBe('poster');
  // Save it, then pick another look and come back to the saved one.
  const saveChip = tree.root.findAll((n) => isPressable(n) && n.props.accessibilityRole === 'button' && texts(n).join('').includes('Save this'))[0];
  act(() => saveChip.props.onPress());
  expect(seen.lockSaved).toHaveLength(1);
  press(/^Dim\./);
  expect(seen.lock.style).toBe('dim');
  press(/^Use /);
  expect(seen.lock.look).toBe('poster');
  // Widgets view: with four chosen, a fifth is refused.
  const edit = tree.root.findAll((n) => isPressable(n) && texts(n).join('') === 'Widgets')[0];
  act(() => edit.props.onPress());
  for (const label of ['Weather', 'Battery', 'Next event', 'Next alarm', 'World clock']) {
    const row = tree.root.findAll((n) => isPressable(n) && n.props.accessibilityLabel === label)[0];
    const on = row.props.accessibilityState.checked;
    if (!on) act(() => row.props.onPress());
  }
  expect(seen.lock.widgets.length).toBe(4);
  act(() => tree.unmount());
});
