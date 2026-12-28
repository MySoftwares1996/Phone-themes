import {RELOCK_AFTER_MS, shouldRelock} from '../../src/dialer/logic/lock';

test('locks again only after the app was away long enough', () => {
  expect(shouldRelock(true, 1000, 1000 + RELOCK_AFTER_MS)).toBe(true);
  expect(shouldRelock(true, 1000, 1000 + RELOCK_AFTER_MS - 1)).toBe(false);
});
test('never locks when the lock is off or the app never left', () => {
  expect(shouldRelock(false, 0, 999999)).toBe(false);
  expect(shouldRelock(true, null, 999999)).toBe(false);
});
