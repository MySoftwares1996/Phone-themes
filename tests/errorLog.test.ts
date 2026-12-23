import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));

import { noted, quietErrorLines } from '../src/support/errorLog';

beforeEach(() => mockFake.store.clear());

test('a failure is recorded with where and why', () => {
  noted('Widgets')(new Error('no permission'));
  expect(quietErrorLines()).toHaveLength(1);
  expect(quietErrorLines()[0]).toMatch(/Widgets - no permission$/);
});

test('the same failure again counts up instead of adding lines', () => {
  const log = noted('Share');
  log(new Error('cancelled'));
  log(new Error('cancelled'));
  log(new Error('cancelled'));
  expect(quietErrorLines()).toHaveLength(1);
  expect(quietErrorLines()[0]).toMatch(/\(x3\)$/);
});

test('a repeat moves to the end, so it never hides a newer failure', () => {
  noted('A')(new Error('one'));
  noted('B')(new Error('two'));
  noted('A')(new Error('one'));
  const lines = quietErrorLines();
  expect(lines[0]).toMatch(/B - two/);
  expect(lines[1]).toMatch(/A - one \(x2\)/);
});

test('only the 15 newest are kept', () => {
  for (let i = 0; i < 25; i++) noted('W')(new Error(`e${i}`));
  const lines = quietErrorLines();
  expect(lines).toHaveLength(15);
  expect(lines[14]).toMatch(/e24/);
  expect(lines[0]).toMatch(/e10/);
});

test('non-Error values and missing reasons are handled', () => {
  noted('X')('plain text');
  noted('Y')();
  const text = quietErrorLines().join('\n');
  expect(text).toMatch(/X - plain text/);
  expect(text).toMatch(/Y - failed/);
});

test('a broken stored value never throws', () => {
  mockFake.store.set('quietErrors', '{not json');
  expect(quietErrorLines()).toEqual([]);
  expect(() => noted('Z')(new Error('after corruption'))).not.toThrow();
  expect(quietErrorLines()).toHaveLength(1);
});
