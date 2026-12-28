import { closeEmptyPages, onPage, pageCount, placeWidget, type PlacedWidget } from '../src/widgets/widgetLayout';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: null }));

const w = (id: string, page?: number): PlacedWidget => ({ id, type: 'weather', size: 'small', ...(page == null ? {} : { page }) });
const ids = (list: PlacedWidget[], page: number) => onPage(list, page).map((x) => x.id);

test('a widget is placed at a position on the same or another home screen', () => {
  const list = [w('a'), w('b'), w('c'), w('d', 1)];
  expect(ids(placeWidget(list, 'a', 0, 2), 0)).toEqual(['b', 'c', 'a']);
  expect(ids(placeWidget(list, 'c', 0, 0), 0)).toEqual(['c', 'a', 'b']);
  const moved = placeWidget(list, 'b', 1, 0);
  expect([ids(moved, 0), ids(moved, 1)]).toEqual([['a', 'c'], ['b', 'd']]);
  expect(ids(placeWidget(list, 'a', 1, 9), 1)).toEqual(['d', 'a']);
  expect(placeWidget(list, 'none', 1, 0)).toBe(list);
});

test('empty home screens close up', () => {
  const list = [w('a'), w('b', 3)];
  expect(pageCount(list)).toBe(4);
  expect(pageCount(closeEmptyPages(list))).toBe(2);
  expect(pageCount(closeEmptyPages([w('b', 2)]))).toBe(1);
  expect(pageCount([])).toBe(1);
  const same = [w('a'), w('b', 1)];
  expect(closeEmptyPages(same)).toBe(same);
});
