import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));
jest.mock('expo-updates', () => ({}));

import { noted, quietErrorLines } from '../src/support/errorLog';
import { clearReport, linesAfter } from '../src/support/report';

test('after Clear the recorded failures are gone', () => {
  Object.assign(mockFake.kit, { getExitReasons: () => [], clearLastProblem: () => true });
  noted('A')(new Error('one'));
  clearReport();
  expect(quietErrorLines()).toEqual([]);
});

test('only log lines written after Clear are kept', () => {
  const log = '--------- beginning of main\n12-24 00:40:09.410 W old\n12-24 00:42:00.000 W new';
  expect(linesAfter(log, new Date(2026, 11, 24, 0, 41).getTime())).toBe('12-24 00:42:00.000 W new');
});
