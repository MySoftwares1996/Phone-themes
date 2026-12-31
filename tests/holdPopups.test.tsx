import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Controls } from '../src/controlcenter/Controls';
import { controlCenter } from '../src/controlcenter/native';
import { shared as mockFake } from './helpers';

jest.mock('../src/hooks/useInstalledApps', () => ({ useInstalledApps: () => ({ apps: [], defaults: {}, available: true }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../modules/launcher-kit', () => ({
  get LauncherKit() {
    return require('./helpers').shared.kit;
  },
}));

const mockSet = jest.fn((_name: string, _value: number) => 'ok');
const mockStore = new Map<string, string>();
jest.mock('../src/controlcenter/native', () => ({
  readSaved: (key: string) => JSON.parse(mockStore.get(key) ?? 'null'),
  writeSaved: (key: string, value: unknown) => mockStore.set(key, JSON.stringify(value)),
  controlCenter: {
    getState: () => ({ brightness: 0.5, autoBrightness: false, darkMode: false, timeout: 30000, volumes: [{ name: 'media', level: 3, min: 0, max: 10 }], ringer: 0, dnd: false, canDnd: true, torch: false, hasTorch: true, torchLevels: 4, health: null, temperature: null, storageFree: 1, storageTotal: 2, network: 'wifi' }),
    set: (name: string, value: number) => mockSet(name, value),
    getDevice: () => undefined,
    getBluetoothDevices: () => null,
  },
}));

let tree: ReactTestRenderer;
const find = (label: string) => tree.root.findAll((n) => n.props?.accessibilityLabel === label);
const draw = () => act(async () => void (tree = create(createElement(Controls, { cc: controlCenter! }))));
beforeEach(() => {
  mockFake.store.clear();
  (mockFake.kit as unknown as { getAppIconAsync: () => Promise<null> }).getAppIconAsync = async () => null;
});
afterEach(() => act(() => tree.unmount()));

test('holding the brightness bar opens a pop-up with Auto brightness', async () => {
  await draw();
  expect(find('Auto brightness')).toHaveLength(0);
  const bar = tree.root.findAll((n) => n.props?.accessibilityLabel === 'Brightness' && !!n.props.onLongPress)[0];
  await act(async () => bar.props.onLongPress());
  await act(async () => find('Auto brightness').find((n) => n.props.onPress)!.props.onPress());
  expect(mockSet).toHaveBeenCalledWith('autoBrightness', 1);
});

test('holding the torch opens its card, with a line for each strength', async () => {
  mockStore.clear();
  mockStore.set('moreShortcuts', '3');
  mockStore.set('settings', JSON.stringify({ tiles: ['torch'] }));
  await draw();
  const torch = tree.root.findAll((n) => n.props?.accessibilityLabel === 'Torch' && !!n.props.onLongPress)[0];
  await act(async () => torch.props.onLongPress());
  await act(async () => find('Medium').find((n) => n.props.onPress)!.props.onPress({}));
  expect(mockSet).toHaveBeenCalledWith('torchLevel', 2);
});

test('more shortcuts are added once, and stay off once removed', async () => {
  mockStore.clear();
  mockStore.set('settings', JSON.stringify({ tiles: ['torch', 'camera'] }));
  await draw();
  const tiles = () => JSON.parse(mockStore.get('settings')!).tiles as string[];
  expect(tiles()).toEqual(expect.arrayContaining(['torch', 'camera', 'ringer', 'calendar', 'storage']));
  expect(tiles().filter((t) => t === 'camera')).toHaveLength(1);
  act(() => tree.unmount());
  mockStore.set('settings', JSON.stringify({ tiles: ['torch'] }));
  await draw();
  expect(tiles()).toEqual(['torch']);
});

test('on a new phone, the first shortcut taken off stays off', async () => {
  const { DEFAULT_TILES } = require('../src/controlcenter/tiles');
  // Saving notifications writes the standard set along with itself: that is not a choice of shortcuts either.
  for (const saved of [null, { record: true, tiles: DEFAULT_TILES }]) {
    mockStore.clear();
    if (saved) mockStore.set('settings', JSON.stringify(saved));
    await draw();
    expect(mockStore.get('settings') ?? 'null').toBe(JSON.stringify(saved));
    act(() => tree.unmount());
    const left = (DEFAULT_TILES as string[]).filter((t) => t !== 'calculator');
    mockStore.set('settings', JSON.stringify({ tiles: left }));
    await draw();
    expect(JSON.parse(mockStore.get('settings')!).tiles).toEqual(left);
    if (saved === null) act(() => tree.unmount());
  }
});

test('Extra dim: nothing of it in an older app; with the new one it is put beside the camera once, and switches at a press', async () => {
  const kit = mockFake.kit as unknown as { supportsExtraDim?: () => boolean };
  const get = controlCenter!.getState;
  let dim = false;
  controlCenter!.getState = () => ({ ...get(), service: true, extraDim: dim });
  mockStore.clear();
  mockStore.set('moreShortcuts', '3');
  mockStore.set('settings', JSON.stringify({ tiles: ['torch', 'camera', 'calculator'] }));
  const tiles = () => JSON.parse(mockStore.get('settings')!).tiles as string[];
  try {
    await draw();
    expect([find('Extra dim').length, tiles().length]).toEqual([0, 3]);
    act(() => tree.unmount());
    kit.supportsExtraDim = () => true;
    await draw();
    expect(tiles()).toEqual(['torch', 'camera', 'extraDim', 'calculator']);
    const button = () => find('Extra dim').find((n) => n.props.onPress)!.props;
    expect(button().accessibilityState.selected).toBe(false);
    mockSet.mockImplementationOnce((name, value) => ((dim = name === 'extraDim' && value === 1), 'ok'));
    await act(async () => button().onPress());
    expect(mockSet).toHaveBeenLastCalledWith('extraDim', 1);
    expect(button().accessibilityState.selected).toBe(true);
    act(() => tree.unmount());
    // Taken off, it stays off.
    mockStore.set('settings', JSON.stringify({ tiles: ['torch', 'camera', 'calculator'] }));
    await draw();
    expect(tiles()).toEqual(['torch', 'camera', 'calculator']);
  } finally {
    delete kit.supportsExtraDim;
    controlCenter!.getState = get;
  }
});

test('connections sit in their box, the rest all on the one page', async () => {
  mockStore.clear();
  mockStore.set('moreShortcuts', '2');
  const ids = ['airplane', 'mobileData', 'wifi', 'bluetooth', 'hotspot', 'scanQr', 'torch', 'record', 'camera', 'batterySaver', 'rotation', 'ringer', 'calculator', 'alarms', 'screenshot', 'lockNow', 'location', 'dnd', 'calendar', 'timer', 'cast'];
  mockStore.set('settings', JSON.stringify({ tiles: ids }));
  await draw();
  // Every shortcut that is not placed above has its own button, however many there are.
  for (const name of ['Torch', 'Camera', 'Calculator', 'Alarms', 'Screenshot', 'Lock phone', 'Calendar', 'Cast']) expect(find(name).length).toBeGreaterThan(0);
  // The other two pages lie beside it, behind the signs at the top: out of sight they are out of reach too.
  const sign = (label: string) => act(async () => {
    find(label).find((n) => n.props.onPress)!.props.onPress();
    await new Promise((done) => setTimeout(done, 1200));
  });
  const reached = (label: string) => find(label).some((n) => {
    for (let up: typeof n | null = n; up; up = up.parent) if (up.props.accessibilityElementsHidden) return false;
    return true;
  });
  await sign('Connections page');
  expect([reached('Mobile data'), reached('Sound output'), reached('Torch')]).toEqual([true, false, false]);
  await sign('Music page');
  expect([reached('Mobile data'), reached('Sound output'), reached('Torch')]).toEqual([false, true, false]);
  await sign('Controls page');
  expect([reached('Sound output'), reached('Torch')]).toEqual([false, true]);
});

test('with a large display size every button still fits its place', async () => {
  mockStore.clear();
  await draw();
  const page = tree.root.findAll((n) => n.props?.testID === 'controls-page' && !!n.props.onLayout)[0];
  // As narrow as the page gets with Display size turned right up.
  await act(async () => page.props.onLayout({ nativeEvent: { layout: { width: 260 } } }));
  // The circle and the name under it: every width inside the button, the smallest and the largest.
  const widths = (label: string) => {
    const all = find(label)[0].findAll((n) => typeof n.type === 'string').flatMap((n) => [n.props.style].flat(4)).map((s) => s?.width).filter((w) => typeof w === 'number') as number[];
    return { circle: Math.min(...all.filter((w) => w > 40)), frame: Math.max(...all) };
  };
  // Four to a row underneath; two side by side in each half.
  expect(widths('Torch').circle * 4 + 3 * 14).toBeLessThanOrEqual(260);
  expect(widths('Ring').circle * 2).toBeLessThan((260 - 14) / 2);
  expect(widths('Wi-Fi').frame * 2).toBeLessThan((260 - 14) / 2);
  // A name may be wider than its circle, but never touches the next one.
  expect(widths('Torch').frame).toBeLessThan((260 - 3 * 14) / 4 + 14);
});

test('with nothing playing the music buttons cannot be pressed', async () => {
  mockStore.clear();
  await draw();
  expect(find('Play')[0].props.disabled).toBe(true);
});

test('the Focus button comes once, beside Do not disturb, and opens the four of them', async () => {
  const kit = mockFake.kit as unknown as { focusChanged?: () => void };
  kit.focusChanged = jest.fn();
  mockStore.clear();
  mockStore.set('moreShortcuts', '3');
  mockStore.set('settings', JSON.stringify({ tiles: ['torch', 'dnd', 'camera'] }));
  await draw();
  expect(JSON.parse(mockStore.get('settings')!).tiles).toEqual(['torch', 'dnd', 'focus', 'camera']);
  await act(async () => find('Focus').find((n) => n.props.onPress)!.props.onPress());
  await act(async () => tree.root.findAll((n) => !!n.props?.onPress && n.props.accessibilityRole === 'button' && n.findAll((c) => c.props?.children === '1 hour').length > 0).at(-1)!.props.onPress());
  await act(async () => find('Driving').find((n) => n.props.onPress)!.props.onPress());
  expect(kit.focusChanged).toHaveBeenCalled();
  expect(JSON.parse(mockFake.store.get('focusNow')!).mode).toBe('driving');
  expect(find('Driving').some((n) => n.props.accessibilityRole === 'switch' && n.props.accessibilityState?.checked)).toBe(true);
  delete kit.focusChanged;
});
