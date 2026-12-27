import { createElement } from 'react';
import { act, create } from 'react-test-renderer';

import { DEFAULT_LOCK, normalizeLock } from '../src/lockscreen/config';
import { LockClock } from '../src/lockscreen/LockClock';

test('the clock look is Contrast unless Texture was chosen', () => {
  expect(normalizeLock({}).finish).toBe('contrast');
  expect(normalizeLock({ finish: 'texture' }).finish).toBe('texture');
  expect(normalizeLock({ finish: 'other' }).finish).toBe('contrast');
});

test('Texture draws the digits from see-through to nearly solid', async () => {
  const look = { ...DEFAULT_LOCK, style: 'tall' as const, color: 'white' as const, finish: 'texture' as const, size: 100 };
  const element = createElement(LockClock, { now: new Date(2026, 0, 1, 6, 21), format: () => '6:21', look, maxWidth: 320 });
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(element)));
  const drawn = JSON.stringify(tree.toJSON());
  // Drawn once at its clearest, then thickened by layers reaching from the foot: 0.96 in all at the bottom.
  const alphas = [...drawn.matchAll(/rgba\(255,255,255,([0-9.]+)\)/g)].map((m) => Number(m[1]));
  expect(alphas[0]).toBe(0.58);
  expect(1 - alphas.reduce((left, a) => left * (1 - a), 1)).toBeCloseTo(0.96, 2);
  act(() => tree.unmount());
});

test('Tall glass is see-through and Tall solid is not, both stretched to the height asked for', async () => {
  for (const [style, glass] of [['tallGlass', true], ['tall', false]] as const) {
    const look = { ...DEFAULT_LOCK, style, color: 'white' as const, font: 'stretch' as const, size: 150 };
    const element = createElement(LockClock, { now: new Date(2026, 0, 1, 9, 41), format: () => '9:41', look, maxWidth: 320, maxHeight: 300 });
    let tree!: ReturnType<typeof create>;
    await act(async () => void (tree = create(element)));
    const drawn = JSON.stringify(tree.toJSON());
    expect(drawn).toContain('"height":300');
    // Glass is the edged digit pictures; solid is text, stretched.
    expect(drawn.includes('glass-9-rim.png')).toBe(glass);
    expect(drawn.includes('scaleY')).toBe(!glass);
    act(() => tree.unmount());
  }
});
