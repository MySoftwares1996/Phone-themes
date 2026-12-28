import {lockWatch, RELOCK_AFTER_MS} from '../../src/dialer/logic/lock';

// The home screen and the phone app share one process: the lock follows which of the phone app's screens is in front.
const LONG = RELOCK_AFTER_MS + 1;

test('locks again after the phone app was left for a while', () => {
  const seen = lockWatch();
  expect(seen('dialer', true, 0)).toBe(false);
  seen(null, true, 1000);
  expect(seen('dialer', true, 1000 + LONG)).toBe(true);
});

test('a quick look elsewhere does not lock, and the lock switched off never does', () => {
  const seen = lockWatch();
  seen(null, true, 0);
  expect(seen('dialer', true, 5000)).toBe(false);
  seen(null, false, 6000);
  expect(seen('dialer', false, 6000 + LONG)).toBe(false);
});

test('a long call made from the app does not lock it', () => {
  const seen = lockWatch();
  seen(null, true, 0);
  seen('incall', true, 200);
  seen(null, true, 200 + LONG);
  expect(seen('dialer', true, 400 + LONG)).toBe(false);
});

test('a call that rang while the app was away does not unlock it', () => {
  const seen = lockWatch();
  seen(null, true, 0);
  seen('incall', true, LONG);
  seen(null, true, LONG + 5000);
  expect(seen('dialer', true, LONG + 5200)).toBe(true);
});
