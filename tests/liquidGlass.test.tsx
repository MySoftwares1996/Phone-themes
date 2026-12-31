import { figures } from '../src/lockscreen/figures';
import { DEFAULT_LOCK, normalizeLock } from '../src/lockscreen/config';

test('every time of the day fits the width at any height and weight, and every line has its numbers', () => {
  for (const maxWidth of [184, 320, 640]) {
    for (const high of [40, 110, 184, 320]) {
      for (const weight of ['light', 'regular', 'heavy'] as const) {
        for (const text of ['0:00', '1:11', '4:47', '10:28', '23:59', '6:35', '07', '21']) {
          const shape = figures(text, { high, maxWidth, weight, pad: 14 })!;
          expect(shape.wide).toBeLessThanOrEqual(maxWidth + 0.01);
          expect(shape.ends).toHaveLength(text.length);
          expect(shape.pen).toBeLessThan(high / 3);
          for (const part of shape.parts) expect(part).toMatch(/^[fes] 1 1 0 0 [\d.]+\|(?:[ML]-?[\d.]+ -?[\d.]+|C(?:-?[\d.]+ ){5}-?[\d.]+|Z)+$/);
        }
      }
    }
  }
  expect(figures('१०:२८', { high: 100, maxWidth: 300, weight: 'regular', pad: 0 })).toBeNull();
});

test('a pen’s stroke is as wide however tall the figures are drawn', () => {
  const at = (high: number) => figures('10:28', { high, maxWidth: 284, weight: 'regular', pad: 0 })!.pen;
  expect(at(320)).toBeCloseTo(at(184), 5);
});

test('glass clocks from before take the Liquid Glass once; other clocks, small ones and later choices stay', () => {
  expect(normalizeLock({ version: 7, style: 'big', font: 'serif', finish: 'glass', clarity: 0.3, clockSize: 120, color: 'gold' })).toMatchObject({ font: 'sleek', clarity: 0.5, clockSize: DEFAULT_LOCK.clockSize, color: 'gold', version: 8 });
  expect(normalizeLock({ version: 7, style: 'big', font: 'soft', finish: 'glass', clockSize: 300 }).clockSize).toBe(300);
  expect(normalizeLock({ version: 7, style: 'lines', font: 'soft', finish: 'glass', clockSize: 250 })).toMatchObject({ font: 'sleek', clockSize: 250 });
  expect(normalizeLock({ version: 7, style: 'big', font: 'serif', finish: 'neon', clockSize: 120 })).toMatchObject({ font: 'serif', clockSize: 120 });
  expect(normalizeLock({ version: 8, style: 'big', font: 'soft', finish: 'glass', clarity: 0.2, clockSize: 90 })).toMatchObject({ font: 'soft', clarity: 0.2, clockSize: 90 });
});
