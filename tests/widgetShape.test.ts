jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  return { LauncherKit: shared.kit };
});

import {
  heightFactor,
  lookOf,
  measure,
  rowFactor,
  shapeFor,
  stepsFor,
  toRows,
  unitFor,
  type PlacedWidget,
} from '../src/widgets/widgetLayout';

const w = (id: string, type: PlacedWidget['type'], size: PlacedWidget['size'], step?: PlacedWidget['step']): PlacedWidget => ({
  id,
  type,
  size,
  ...(step ? { step } : {}),
});

describe('widget width and height steps', () => {
  it('reads Half or Full and the height from a widget, a Large one being Full and Double', () => {
    expect(lookOf(w('a', 'weather', 'small'))).toEqual({ width: 'half', height: 'normal' });
    expect(lookOf(w('a', 'weather', 'medium', 'tall'))).toEqual({ width: 'full', height: 'tall' });
    expect(lookOf(w('a', 'notes', 'large'))).toEqual({ width: 'full', height: 'double' });
  });

  it('turns a look into a size and step, and refuses what a widget cannot be', () => {
    expect(shapeFor('weather', { width: 'half', height: 'normal' })).toEqual({ size: 'small' });
    expect(shapeFor('weather', { width: 'full', height: 'short' })).toEqual({ size: 'medium', step: 'short' });
    expect(shapeFor('clock', { width: 'half', height: 'double' })).toBeNull();
    expect(shapeFor('weather', { width: 'half', height: 'short' })).toBeNull();
    expect(stepsFor('clock')).not.toContain('double');
    // Recent calls has no Half version.
    expect(shapeFor('calls', { width: 'half', height: 'normal' })).toBeNull();
  });

  it('uses the height chosen by hand instead of the automatic one, and 2 for Large or Double', () => {
    expect(heightFactor('battery', 'small', true)).toBe(0.72);
    expect(heightFactor('battery', 'small', true, 'tall')).toBe(1.5);
    expect(heightFactor('battery', 'small', false, 'short')).toBe(0.6);
    expect(heightFactor('notes', 'large')).toBe(2);
    expect(heightFactor('notes', 'medium', true, 'double')).toBe(2);
  });

  it('makes a row as tall as its tallest widget, and counts the gap inside a double-height row', () => {
    const rows = toRows([w('a', 'weather', 'small'), w('b', 'calendar', 'small', 'double')]);
    expect(rowFactor(rows[0])).toBe(2);
    expect(measure(rows)).toEqual({ units: 2, gaps: 1 });
    const plain = toRows([w('a', 'weather', 'small'), w('b', 'calendar', 'small')]);
    expect(measure(plain).units).toBeLessThan(2);
  });

  it('shrinks the squares when widgets are made taller so the page still fits', () => {
    const normal = toRows([w('a', 'notes', 'medium'), w('b', 'notes', 'medium')]);
    const tall = toRows([w('a', 'notes', 'medium', 'tall'), w('b', 'notes', 'medium', 'tall')]);
    expect(unitFor(tall, 320, 300)).toBeLessThan(unitFor(normal, 320, 300));
  });
});
