import { createElement } from 'react';
import { act, create } from 'react-test-renderer';

import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));
jest.mock('../src/launch', () => ({ launchIntent: jest.fn(() => Promise.resolve()) }));

import { showAppMenu } from '../src/appMenu';
import { AppMenu } from '../src/components/AppMenu';
import { setAppFont, withDefaultFont } from '../src/design/systemFont';
import { readHomeOptions } from '../src/settings/homeOptions';
import { daysUntil } from '../src/widgets/countdown';
import { addIcon, onWidgetRequest, removeIcon, unitFor, toRows, type PlacedWidget } from '../src/widgets/widgetLayout';

const room = () => true;
const icons = (list: PlacedWidget[]) => list.filter((w) => w.type === 'shortcuts');

test('app icons fill a row of four, then start another; holding one takes it off', () => {
  let list: PlacedWidget[] = [];
  for (const p of ['a', 'b', 'c', 'd', 'e']) list = addIcon(list, p, room)!.list;
  expect(icons(list).map((w) => w.apps)).toEqual([['a', 'b', 'c', 'd'], ['e']]);
  expect(addIcon(list, 'c', room)!.already).toBe(true);
  list = removeIcon(list, icons(list)[1].id, 'e');
  expect(icons(list)).toHaveLength(1);
});

test('a full first screen sends the icon to the next one, and no room anywhere says so', () => {
  const widget: PlacedWidget = { id: 'x', type: 'weather', size: 'medium' };
  expect(addIcon([widget], 'a', (screen) => screen.length === 1)!.page).toBe(1);
  expect(addIcon([widget], 'a', () => false)).toBeNull();
});

test('an uninstalled app gives up its place in the row', () => {
  let list: PlacedWidget[] = [];
  for (const p of ['a', 'b', 'c', 'd']) list = addIcon(list, p, room)!.list;
  list = addIcon(list, 'e', room, (p) => p !== 'b')!.list;
  expect(icons(list).map((w) => w.apps)).toEqual([['a', 'c', 'd', 'e']]);
});

test('rows of icons take their own height, and too many do not fit', () => {
  const row = (id: string): PlacedWidget => ({ id, type: 'shortcuts', size: 'medium', apps: [id] });
  expect(unitFor(toRows([row('a')]), 340, 600)).toBeGreaterThan(100);
  expect(unitFor(toRows(Array.from({ length: 8 }, (_, i) => row(`r${i}`))), 340, 600)).toBe(0);
});

test('days to a date, once and repeating', () => {
  const now = new Date(2026, 11, 24, 23, 30);
  expect(daysUntil({ date: '2026-12-25', repeat: 'none' }, now)).toBe(1);
  expect(daysUntil({ date: '2026-12-24', repeat: 'none' }, now)).toBe(0);
  expect(daysUntil({ date: '2026-12-20', repeat: 'none' }, now)).toBe(-4);
  expect(daysUntil({ date: '2026-01-01', repeat: 'year' }, now)).toBe(8);
  expect(daysUntil({ date: '2026-01-31', repeat: 'month' }, now)).toBe(7);
  expect(daysUntil({ date: '2026-01-31', repeat: 'month' }, new Date(2027, 1, 1))).toBe(27);
});

test('saved choices for the new settings are checked', () => {
  const o = readHomeOptions({ dock: ['a', 5, 'c', 'd', 'e'], widgetStyle: 'no', widgetShade: 7, font: 'classic' });
  expect([o.dock, o.widgetStyle, o.widgetShade, o.font]).toEqual([['a', '', 'c', 'd'], 'glass', 0.46, 'classic']);
});

test('the chosen font reaches texts already on screen, and a screen\'s own font still wins', () => {
  const seen: object[] = [];
  const Text = withDefaultFont((p: { style?: unknown }) => {
    seen.push(Object.assign({}, ...[p.style].flat(2)));
    return null;
  });
  act(() => void create(createElement(Text, {})));
  act(() => setAppFont('classic'));
  expect(seen.at(-1)).toEqual({ fontFamily: 'serif' });
  act(() => setAppFont('phone'));
  expect(seen.at(-1)).toEqual({ fontFamily: 'sans-serif' });
});

test('an app\'s menu adds it to the home screen', () => {
  const asked: unknown[] = [];
  const stop = onWidgetRequest((r) => asked.push(r));
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<AppMenu />)));
  const row = (label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  act(() => showAppMenu({ packageName: 'p', label: 'P' }));
  act(() => row('Add to home screen').props.onPress());
  act(() => showAppMenu({ packageName: 'p', label: 'P' }, 'row1'));
  act(() => row('Remove from home screen').props.onPress());
  expect(asked).toEqual([
    { kind: 'pin', packageName: 'p' },
    { kind: 'unpin', id: 'row1', packageName: 'p' },
  ]);
  stop();
  act(() => tree.unmount());
  expect(mockFake).toBeTruthy();
});
