// The Control Center closes its own gaps: whatever is put on it or taken off, the others move up and no place stays empty.
import { arrange, fitAcross, fitRows, PER_PAGE, ROW_GAP } from '../src/controlcenter/arrange';
import { CONTROLS, DEFAULT_TILES } from '../src/controlcenter/tiles';

const LINKS = ['airplane', 'hotspot', 'wifi', 'mobileData', 'bluetooth', 'vpn', 'location'];
const MORE = ['torch', 'timer', 'camera', 'calculator', 'alarms', 'scanQr', 'cast', 'note', 'app:one', 'app:two'];

test('as it was with everything on: three connections and the small signs, rotation and the bell over Do not disturb', () => {
  const at = arrange([...LINKS, 'rotation', 'dnd', 'torch', 'timer']);
  expect(at).toEqual({
    large: ['airplane', 'hotspot', 'wifi'], small: ['mobileData', 'bluetooth', 'vpn', 'location'],
    beside: [['rotation', 'ringer'], ['dnd']], pages: [['torch', 'timer']],
  });
});

test('Do not disturb taken off: the next two shortcuts come up beside the bars, and put on again they go back', () => {
  const tiles = ['wifi', 'rotation', 'dnd', 'torch', 'timer', 'camera'];
  const without = arrange(tiles.filter((id) => id !== 'dnd'));
  expect(without.beside).toEqual([['rotation', 'ringer'], ['torch', 'timer']]);
  expect(without.pages).toEqual([['camera']]);
  expect(arrange(tiles).beside).toEqual([['rotation', 'ringer'], ['dnd']]);
  expect(arrange(tiles).pages).toEqual([['torch', 'timer', 'camera']]);
});

test('rotation taken off: the next one stands beside the bell', () => {
  expect(arrange(['dnd', 'torch', 'timer']).beside).toEqual([['ringer', 'torch'], ['dnd']]);
  expect(arrange(['torch', 'timer', 'camera', 'note']).beside).toEqual([['ringer', 'torch'], ['timer', 'camera']]);
});

test('with too few to fill the places, those there are take the whole width', () => {
  expect(arrange(['torch', 'timer']).beside).toEqual([['ringer', 'torch'], ['timer']]);
  expect(arrange(['torch']).beside).toEqual([['ringer'], ['torch']]);
  expect(arrange(['dnd']).beside).toEqual([['ringer'], ['dnd']]);
  expect(arrange([]).beside).toEqual([['ringer']]);
});

test('a connection taken off: the next one moves up out of the small signs', () => {
  expect(arrange(LINKS.filter((id) => id !== 'airplane'))).toMatchObject({ large: ['hotspot', 'wifi', 'mobileData'], small: ['bluetooth', 'vpn', 'location'] });
  // Four have a place each.
  expect(arrange(['wifi', 'bluetooth'])).toMatchObject({ large: ['wifi', 'bluetooth', 'vpn', 'location'], small: [] });
});

test('whatever is on it: everything once, in its own order, and no empty place before the last', () => {
  // Every choice of connections, rotation and Do not disturb, with nought to ten others and with many.
  const some = [...LINKS.slice(0, 5), 'rotation', 'dnd'];
  const many = CONTROLS.map((c) => c.id).filter((id) => !LINKS.includes(id) && !['rotation', 'dnd', 'ringer'].includes(id));
  for (let choice = 0; choice < 2 ** some.length; choice++) {
    const chosen = some.filter((_, i) => choice & (1 << i));
    for (const others of [...MORE.map((_, i) => MORE.slice(0, i)), MORE, many]) {
      const tiles = [...others, ...chosen];
      const { large, small, beside, pages } = arrange(tiles);
      const all = [...large, ...small, ...beside.flat(), ...pages.flat()];
      expect(new Set(all).size).toBe(all.length);
      expect([...all].sort()).toEqual([...new Set([...tiles, 'vpn', 'location', 'ringer'])].sort());
      // The connections box is full; with fewer than four it holds two or three.
      expect(large.length).toBe(Math.min(chosen.filter((id) => LINKS.includes(id)).length + 2, small.length ? 3 : 4));
      expect(small.length).not.toBe(1);
      // Beside the bars both rows are filled, unless nothing but the bell is there.
      expect(beside.length).toBe(others.length === 0 && !chosen.includes('dnd') && !chosen.includes('rotation') ? 1 : 2);
      if (pages.flat().length) expect(beside.flat().length).toBe(chosen.includes('dnd') ? 3 : 4);
      // Every page but the last is full, and the others keep their order.
      pages.slice(0, -1).forEach((page) => expect(page.length).toBe(PER_PAGE));
      expect([...beside.flat(), ...pages.flat()].filter((id) => others.includes(id))).toEqual(others);
    }
  }
});

test('what this phone does not have leaves no gap either, and the standard set fills its places', () => {
  expect(arrange(['nfc', 'torch', 'timer'], ['nfc']).beside).toEqual([['ringer', 'torch'], ['timer']]);
  const at = arrange(DEFAULT_TILES);
  expect([at.large.length, at.small.length, at.beside.map((row) => row.length)]).toEqual([3, 4, [2, 1]]);
});

test('the round buttons fill their column while there is room, then they get smaller, then there are more pages', () => {
  // The owner's phone: 789 dp high, its columns 64 dp wide.
  const own = { height: 789 - 116 - 152 - 42, column: 64.2, name: 17 };
  expect(fitRows({ ...own, count: 10 })).toEqual({ size: 64.2, rows: 3 });
  const many = fitRows({ ...own, count: 16 });
  expect(many.rows).toBe(4);
  expect(many.size).toBeGreaterThan(53);
  expect(many.size).toBeLessThan(64);
  // Nothing at all below the bars, and a phone so low that hardly one row fits there.
  expect(fitRows({ ...own, count: 0 })).toEqual({ size: 64.2, rows: 1 });
  expect(fitRows({ height: 200, column: 60, name: 17, count: 30 })).toEqual({ size: 60 * 0.84, rows: 1 });
  // Whatever the phone, what goes on a page has room on it.
  for (let height = 260; height < 900; height += 10) for (const column of [50, 64.2, 90]) for (const count of [1, 5, 12, 13, 40]) {
    const { size, rows } = fitRows({ height, column, name: 17, count });
    expect(size).toBeLessThanOrEqual(84);
    if (rows > 1) expect((rows + 2) * (size + 17) + rows * ROW_GAP).toBeLessThanOrEqual(height + 1);
  }
});

test('fewer to a page: the rest go on further ones, none is lost', () => {
  const tiles = ['torch', 'timer', 'camera', 'note', 'calculator', 'alarms', 'calendar', 'cast', 'storage', 'about'];
  const { beside, pages } = arrange(['rotation', ...tiles], [], 4);
  expect(pages.map((p) => p.length)).toEqual([4, 4]);
  expect([...beside.flat().slice(2), ...pages.flat()]).toEqual(tiles);
});

test('on a screen that lies on its side both halves stay on it, whatever the phone', () => {
  for (let height = 150; height < 420; height += 7) for (const box of [132, 140, 152]) for (const column of [64.2, 78, 90]) for (const count of [0, 4, 5, 12, 30]) {
    const { size, rows } = fitAcross({ box, height, column, name: 17, count });
    // The two rows beside the bars are as tall as the box above them.
    expect(2 * (size + 17) + ROW_GAP).toBeLessThanOrEqual(box + 1);
    if (rows > 1) expect(rows * (size + 17 + ROW_GAP) - ROW_GAP).toBeLessThanOrEqual(height + 1);
    expect(rows).toBeGreaterThanOrEqual(1);
  }
});
