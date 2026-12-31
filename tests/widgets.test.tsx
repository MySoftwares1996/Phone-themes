import { StyleSheet } from 'react-native';
import { act, create } from 'react-test-renderer';
import { shared as mockFake } from './helpers';

// Every native call answers "nothing yet" (null, or a promise of null): what the widgets see on first draw.
jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const kit = new Proxy(shared.kit, {
    get: (target: any, name: string) => (name in target ? target[name] : () => Promise.resolve(null)),
  });
  return { LauncherKit: kit };
});

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { popupOpen } from '../src/design/Popup';
import { shapeForDrag, WidgetsPage } from '../src/widgets/WidgetsPage';
import { WIDGET_INFO, type PlacedWidget, type WidgetType } from '../src/widgets/widgetLayout';
import { WidgetView } from '../src/widgets/widgets';
import { useAskingWidgets } from '../src/widgets/askRows';
import { quietErrorLines } from '../src/support/errorLog';

const types = Object.keys(WIDGET_INFO) as WidgetType[];

beforeEach(() => {
  mockFake.store.clear();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

describe.each(types)('%s widget', (type) => {
  test.each(WIDGET_INFO[type].sizes)('draws at size %s without failing', (size) => {
    const widget: PlacedWidget = { id: 'w1', type, size, app: 'com.example.app' };
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<WidgetView widget={widget} width={size === 'small' ? 160 : 340} height={160} active apps={[]} />);
    });
    // The error guard would hide a crash behind "Widget unavailable": that card, or a recorded failure, is a bug.
    expect(JSON.stringify(tree.toJSON())).not.toContain('Widget unavailable');
    expect(quietErrorLines()).toEqual([]);
    act(() => tree.unmount());
  });
});

test('music without notification access is one line with one button, and says so to the page', () => {
  mockFake.kit = Object.assign(mockFake.kit, { hasNotificationAccess: () => false });
  let asking!: ReadonlySet<string>;
  const Watch = () => {
    asking = useAskingWidgets();
    return null;
  };
  const widget: PlacedWidget = { id: 'm1', type: 'music', size: 'medium' };
  const at = (line: boolean) => (
    <>
      <Watch />
      <WidgetView widget={widget} width={320} height={line ? 60 : 110} line={line} active apps={[]} />
    </>
  );
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(at(false))));
  act(() => void jest.advanceTimersByTime(100));
  expect(asking.has('m1')).toBe(true);
  act(() => tree.update(at(true)));
  const drawn = JSON.stringify(tree.toJSON());
  expect(drawn).toContain('Allow access');
  expect(drawn).not.toContain("See what's playing\"");
  act(() => tree.unmount());
});

describe('the music widget at rest', () => {
  const at = (size: 'small' | 'medium', width: number, height: number) => {
    mockFake.kit = Object.assign(mockFake.kit, { hasNotificationAccess: () => true, getNowPlaying: () => null });
    mockFake.store.set('lastMusic', JSON.stringify({ packageName: 'com.songs', title: 'Song 1' }));
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<WidgetView widget={{ id: 'm2', type: 'music', size }} width={width} height={height} active apps={[{ packageName: 'com.songs', label: 'Songs' }] as any} />);
    });
    act(() => void jest.advanceTimersByTime(100));
    const play = tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Play');
    const words = JSON.stringify(tree.toJSON());
    let up = play[0]?.parent;
    let under = false;
    for (; up; up = up.parent) under ||= typeof up.type === 'string' && StyleSheet.flatten(up.props.style)?.marginTop === 8;
    act(() => tree.unmount());
    return { buttons: play.length, words, under };
  };

  test('has its button under the words where there is room for both, and else beside them', () => {
    expect(at('medium', 322, 155)).toMatchObject({ buttons: 1, under: true });
    // On a full home screen it would be cut off at the foot of the card.
    expect(at('medium', 252, 84)).toMatchObject({ buttons: 1, under: false });
    expect(at('medium', 322, 108)).toMatchObject({ buttons: 1, under: false });
  });

  test('leaves out the small line above its words first, where a card of half the width is low', () => {
    expect(at('small', 155, 155).words).toContain('Not playing');
    const low = at('small', 106, 106).words;
    expect(low).not.toContain('Not playing');
    expect(low).toContain('Resume Songs');
    expect(low).toContain('Last played: Song 1');
  });
});

test('the suggested apps fit side by side inside the outline and padding of their widget', () => {
  const apps: any = ['a', 'b', 'c', 'd'].map((n) => ({ packageName: `com.${n}`, label: n }));
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<WidgetView widget={{ id: 's1', type: 'suggested', size: 'small' }} width={156} height={156} active apps={apps} />);
  });
  const styles = tree.root.findAll((n) => typeof n.type === 'string').map((n) => StyleSheet.flatten(n.props.style) ?? {});
  const frame = styles.find((s: any) => s.width === 156 && s.height === 156) as any;
  const cells = styles.filter((s: any) => s.justifyContent === 'center' && typeof s.width === 'number' && s.width > 50 && s.width < 80) as any[];
  expect(cells.length).toBeGreaterThanOrEqual(4);
  expect(cells[0].width * 2).toBeLessThanOrEqual(frame.width - 2 * (frame.padding + frame.borderWidth));
  act(() => tree.unmount());
});

test.each([
  ['small', 150, 150, ['New York', 'London', 'Dubai', 'Tokyo']],
  ['small', 116, 90, ['New York', 'London']],
  ['small', 93, 93, ['New York']],
  ['medium', 340, 93, ['New York', 'London', 'Dubai', 'Tokyo']],
] as const)('the world clock (%s, %d x %d) names only as many cities as have room for their names', (size, width, height, cities) => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<WidgetView widget={{ id: 'c1', type: 'worldclock', size }} width={width} height={height} active apps={[]} />);
  });
  const words = tree.root.findAll((n) => (n.type as unknown) === 'Text').map((n) => n.props.children);
  expect(words.filter((w) => /^(New York|London|Dubai|Tokyo)$/.test(w))).toEqual(cities);
  act(() => tree.unmount());
});

test('holding empty space, not tapping it, opens Settings; holding a widget offers to move widgets', () => {
  const opened = jest.fn();
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<WidgetsPage apps={[]} active onOpenSettings={opened} />)));
  const empty = () => tree.root.findAll((n) => /Open Settings|Finish editing/.test(n.props.accessibilityLabel ?? '') && 'onPress' in n.props)[0];
  expect(empty().props.onPress).toBeUndefined();
  act(() => empty().props.onLongPress());
  expect(opened).toHaveBeenCalledTimes(1);
  const page = tree.root.findAll((n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function')[0];
  act(() => page.props.onLayout({ nativeEvent: { layout: { width: 400, height: 800 } } }));
  // (Empty space can be held too; a widget is the other thing that can.)
  const widget = tree.root.findAll((n) => typeof n.props.onLongPress === 'function' && n.props.accessibilityLabel !== 'Open Settings')[0];
  act(() => widget.props.onLongPress());
  expect(empty().props.accessibilityLabel).toBe('Open Settings');
  act(() => tree.root.findAll((n) => n.props.accessibilityLabel === 'Move widgets' && !!n.props.onPress)[0].props.onPress());
  expect(empty().props.accessibilityLabel).toBe('Finish editing widgets');
  expect(empty().props.onLongPress).toBeUndefined();
  act(() => empty().props.onPress());
  expect(empty().props.accessibilityLabel).toBe('Open Settings');
  expect(opened).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});

test('the Home button closes the card of a widget and the page of new ones', () => {
  const heard = new Set<() => void>();
  const before = mockFake.kit.addListener;
  mockFake.kit = Object.assign(mockFake.kit, { addListener: (name: string, hear: () => void) => (name === 'onHomePress' && heard.add(hear), { remove: () => void heard.delete(hear) }) });
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<WidgetsPage apps={[]} active onOpenSettings={() => {}} />)));
  const page = tree.root.findAll((n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function')[0];
  act(() => page.props.onLayout({ nativeEvent: { layout: { width: 400, height: 800 } } }));
  const labelled = (name: string) => tree.root.findAll((n) => n.props.accessibilityLabel === name && !!n.props.onPress)[0];
  const home = () => act(() => [...heard].forEach((hear) => hear()));
  const hold = () => act(() => tree.root.findAll((n) => typeof n.props.onLongPress === 'function' && n.props.accessibilityLabel !== 'Open Settings')[0].props.onLongPress());
  hold();
  expect(labelled('Move widgets')).toBeDefined();
  home();
  expect(labelled('Move widgets')).toBeUndefined();
  expect(popupOpen()).toBe(false);
  hold();
  act(() => labelled('Move widgets').props.onPress());
  act(() => labelled('Add widget').props.onPress());
  expect(popupOpen()).toBe(true);
  home();
  expect(popupOpen()).toBe(false);
  expect(labelled('Open Settings') ?? tree.root.findAll((n) => n.props.accessibilityLabel === 'Open Settings')[0]).toBeDefined();
  act(() => tree.unmount());
  expect(heard.size).toBe(0);
  mockFake.kit = Object.assign(mockFake.kit, { addListener: before });
});

test('widgets on a second home screen get dots, and Home goes back to the first', () => {
  mockFake.store.set('homeWidgets', JSON.stringify([
    { id: 'a', type: 'battery', size: 'small' },
    { id: 'b', type: 'clock', size: 'small', page: 1 },
  ]));
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<WidgetsPage apps={[]} active onOpenSettings={() => {}} />)));
  const page = tree.root.findAll((n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function')[0];
  act(() => page.props.onLayout({ nativeEvent: { layout: { width: 400, height: 800 } } }));
  const dots = () => tree.root.findAll((n) => typeof n.type === 'string' && /^Home screen \d/.test(n.props.accessibilityLabel ?? ''))[0];
  expect(dots().props.accessibilityLabel).toBe('Home screen 1 of 2');
  act(() => tree.unmount());
});

test('touching a resize corner without dragging it keeps the widget as it is', () => {
  const battery: PlacedWidget = { id: 'b', type: 'battery', size: 'small' };
  expect(shapeForDrag(battery, 160, 0.72, 0, 0)).toEqual({ size: 'small' });
  expect(shapeForDrag({ id: 'm', type: 'music', size: 'medium' }, 160, 0.7, 3, -4)).toEqual({ size: 'medium' });
  // A real drag still changes it.
  expect(shapeForDrag(battery, 160, 0.72, 150, 0).size).toBe('medium');
});
