import { hitSlopFor, motion, radius, space, touch, type } from '../src/design/tokens';

describe('design tokens', () => {
  it('keeps every gap on the 4-point grid', () => {
    for (const v of Object.values(space)) expect(v % 4).toBe(0);
  });

  it('never sets text smaller than the label size', () => {
    for (const t of Object.values(type)) expect(t.fontSize).toBeGreaterThanOrEqual(type.label.fontSize);
  });

  it('uses growing corner sizes and durations', () => {
    expect(radius.small).toBeLessThan(radius.medium);
    expect(radius.medium).toBeLessThan(radius.large);
    expect(motion.quick).toBeLessThan(motion.base);
    expect(motion.base).toBeLessThan(motion.slow);
  });

  it('lifts a small control to the minimum touch target', () => {
    const s = hitSlopFor(32);
    expect(32 + s.top + s.bottom).toBeGreaterThanOrEqual(touch.min);
    expect(hitSlopFor(touch.min)).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
  });
});
