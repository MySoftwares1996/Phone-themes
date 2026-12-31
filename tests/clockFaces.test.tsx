import { act, create } from 'react-test-renderer';
import { Path } from 'react-native-svg';

import { COLORS, DEFAULT_LOCK, FINISHES, FONTS } from '../src/lockscreen/config';
import { outline, sizeOf } from '../src/lockscreen/Face';
import { LockClock, LockDate, type ClockLook } from '../src/lockscreen/LockClock';

const look = (more: Partial<ClockLook>): ClockLook => ({ ...DEFAULT_LOCK, size: 120, ...more });
const at = new Date(2026, 11, 31, 10, 28);
const draw = async (element: React.ReactElement) => {
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(element)));
  return tree;
};

test('every face has every figure, and the letters for each day and month', () => {
  const days = Array.from({ length: 7 }, (_, i) => new Date(2026, 0, 4 + i).toLocaleDateString('en-IN', { weekday: 'long' }));
  const months = Array.from({ length: 12 }, (_, i) => new Date(2026, i, 1).toLocaleDateString('en-IN', { month: 'long' }));
  for (const { id } of FONTS) {
    for (const text of ['0123456789:', 'Thu, 31 Dec', ...days, ...months]) {
      const made = outline(id, text);
      expect([id, text, !!made]).toEqual([id, text, true]);
      expect(made!.wide).toBeGreaterThan(100);
      expect(made!.d.join('')).not.toMatch(/NaN|undefined/);
    }
  }
  // Letters of another language: the caller writes them itself.
  expect(outline('soft', 'गुरु')).toBeNull();
});

test('the clock keeps to its width and height, and narrow figures are drawn out no more than so far', () => {
  expect(sizeOf(2000, { height: 100, maxWidth: 320 })).toEqual({ across: 0.1, down: 0.1 });
  expect(sizeOf(4000, { height: 300, maxWidth: 320, most: 2.4 })).toEqual({ across: 0.08, down: expect.closeTo(0.192) });
  expect(sizeOf(2000, { height: 300, maxWidth: 320, most: 2.4 })).toEqual({ across: 0.16, down: 0.3 });
});

test.each(FINISHES.map((f) => f.id))('the look “%s” draws in every colour', async (finish) => {
  for (const { id } of COLORS) {
    const tree = await draw(<LockClock now={at} format={() => '10:28'} look={look({ finish, color: id })} maxWidth={320} />);
    expect(tree.root.findAllByType(Path).length).toBeGreaterThan(0);
    act(() => tree.unmount());
  }
});

test('with a colour for each figure, every figure is filled with its own, and ":" with the next one’s', async () => {
  const tree = await draw(<LockClock now={at} format={() => '10:28'} look={look({ finish: 'solid', color: 'sunset', spread: 'each' })} maxWidth={320} />);
  const fills = tree.root.findAllByType(Path).map((p) => String(p.props.fill).replace(/^url\(#f(\d).*/, '$1'));
  // Three colours, four figures: they come round again.
  expect(fills).toEqual(['0', '1', '2', '2', '0']);
  act(() => tree.unmount());
});

test('two lines say the time once, hours over minutes with both figures', async () => {
  const tree = await draw(<LockClock now={at} format={() => '9:05'} look={look({ style: 'lines', finish: 'solid' })} maxWidth={320} />);
  expect(tree.root.findAllByType(Path).map((p) => p.props.d)).toEqual([outline('sleek', '09')!.d.join(''), outline('sleek', '05')!.d.join('')]);
  expect(tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === '9:05')).toHaveLength(1);
});

test('a date in letters no face has is written in the phone’s own', async () => {
  const real = Date.prototype.toLocaleDateString;
  Date.prototype.toLocaleDateString = () => 'गुरु, 31 दिस॰';
  try {
    const tree = await draw(<LockDate now={at} look={look({})} place="above" extra="Sunny 27°" maxWidth={320} />);
    expect(JSON.stringify(tree.toJSON())).toContain('गुरु, 31 दिस॰');
  } finally {
    Date.prototype.toLocaleDateString = real;
  }
});

test('a date in the tall face has the figures of its letters’ face; the clock keeps its own', () => {
  expect(outline('sleek', 'Fri, 31 Jan')).toEqual(outline('soft', 'Fri, 31 Jan'));
  expect(outline('sleek', '10:31')).not.toEqual(outline('soft', '10:31'));
});
