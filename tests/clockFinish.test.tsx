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
  const look = { ...DEFAULT_LOCK, style: 'classic' as const, finish: 'texture' as const, size: 100 };
  const element = createElement(LockClock, { now: new Date(2026, 0, 1, 6, 21), format: () => '6:21', look, maxWidth: 320 });
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(element)));
  const drawn = JSON.stringify(tree.toJSON());
  expect(drawn).toContain('rgba(255,255,255,0.58)');
  expect(drawn).toContain('rgba(255,255,255,0.96)');
  act(() => tree.unmount());
});
