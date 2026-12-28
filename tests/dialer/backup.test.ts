import {acceptable, buildBackup, parseBackup} from '../../src/dialer/logic/backup';

test('round trip keeps settings and notes, drops install details', () => {
  const text = buildBackup({block_spam: false, retention_days: 30, 'note:+911234567890:1700000000000': 'hi', onboarded: true, consent: true, bad: 1.5, nul: null});
  expect(parseBackup(text)).toEqual({block_spam: false, retention_days: 30, 'note:+911234567890:1700000000000': 'hi'});
});

test('rejects text that is not a backup', () => {
  expect(parseBackup('hello')).toBeNull();
  expect(parseBackup('{"a":1}')).toBeNull();
  expect(parseBackup('{"app":"dialer-backup","prefs":null}')).toBeNull();
});

test('a wrong kind of value or an unknown setting is never restored', () => {
  const text = JSON.stringify({
    app: 'dialer-backup',
    prefs: {dial_tones: 'x', theme_mode: true, focus_from: 1.5, block_spam: false, mystery: 1, speed_3: '99999', speed_12: 'no', default_sim: 5},
  });
  expect(parseBackup(text)).toEqual({block_spam: false, speed_3: '99999'});
});

test('install-specific and lock settings are not carried over', () => {
  expect(acceptable('app_lock', true)).toBe(false);
  expect(acceptable('focus_until', '1700000000000')).toBe(false);
  // Without the time it ends at, a Focus that was on would never end, and calls would not ring.
  expect(acceptable('focus_now', true)).toBe(false);
  expect(acceptable('call_style', 1)).toBe(true);
  expect(acceptable('call_style', '1')).toBe(false);
});
