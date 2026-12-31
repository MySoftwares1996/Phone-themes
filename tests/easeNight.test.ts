// Once, Extra dim that came by itself is taken away: nights were too dark to read (the owner, 31 Dec).
import { shared as mockFake } from './helpers';

const mockSet = jest.fn();
let mockDim = true;
jest.mock('../modules/launcher-kit', () => ({ LauncherKit: { ...require('./helpers').shared.kit, nightChanged: jest.fn() } }));
jest.mock('../src/controlcenter/native', () => ({ controlCenter: { getState: () => ({ extraDim: mockDim }), set: (...a: unknown[]) => mockSet(...a) } }));

import { easeNight } from '../src/easeNight';
import { NIGHT, readNight, saveNight } from '../src/night';

beforeEach(() => {
  mockFake.store.clear();
  mockSet.mockClear();
  mockDim = true;
});

test('it goes once: by itself, in the Night routine, and what is on now', () => {
  saveNight({ ...NIGHT, on: true, dim: true });
  easeNight();
  expect(mockFake.store.get('extraDimAuto')).toBe('off');
  expect(readNight()).toEqual({ ...NIGHT, on: true, dim: false });
  expect(mockSet.mock.calls).toEqual([['extraDim', 0]]);
});

test('whoever wants it after that keeps it', () => {
  easeNight();
  mockFake.store.set('extraDimAuto', 'on');
  saveNight({ ...NIGHT, dim: true });
  easeNight();
  expect([mockFake.store.get('extraDimAuto'), readNight().dim, mockSet.mock.calls.length]).toEqual(['on', true, 1]);
});

test('nothing is written where nothing was on', () => {
  mockDim = false;
  easeNight();
  expect([mockFake.store.has('night'), mockSet.mock.calls.length]).toEqual([false, 0]);
});
