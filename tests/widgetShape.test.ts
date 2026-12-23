jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  return { LauncherKit: shared.kit };
});

import {
  GAP,
  LINE_HEIGHT,
  heightFactor,
  isLineRow,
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

describe('one-line rows', () => {
  const none = new Set<string>();

  it('draws a battery alone in its row as a line, not one with a neighbour or a height chosen by hand', () => {
    const line = (list: PlacedWidget[], auto = true) => isLineRow(toRows(list)[0], none, auto);
    expect(line([w('a', 'battery', 'small')])).toBe(true);
    expect(line([w('a', 'battery', 'small'), w('b', 'clock', 'small')])).toBe(false);
    expect(line([w('a', 'battery', 'small', 'tall')])).toBe(false);
    expect(line([w('a', 'battery', 'small')], false)).toBe(false);
    expect(line([w('a', 'clock', 'small')])).toBe(false);
  });

  it('draws a full-wide widget as a line only while it asks for a permission', () => {
    const [row] = toRows([w('m', 'music', 'medium')]);
    expect(isLineRow(row, new Set(['m']))).toBe(true);
    expect(isLineRow(row, none)).toBe(false);
  });

  it('always fits the page with its lines', () => {
    const rows = toRows([w('a', 'weather', 'small'), w('b', 'calendar', 'small'), w('m', 'music', 'medium'), w('c', 'battery', 'small')]);
    const lines = rows.filter((r) => isLineRow(r, new Set(['m'])));
    expect(lines).toHaveLength(2);
    for (const height of [260, 320, 700]) {
      const unit = unitFor(rows, 320, height, true, lines);
      const used = unit * rowFactor(rows[0]) + lines.length * LINE_HEIGHT + 2 * GAP;
      expect(used).toBeLessThanOrEqual(height + 0.01);
    }
  });
});
