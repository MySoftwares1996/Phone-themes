const mockPhone = { answer: null as null | ((v: Record<string, unknown>) => void), fail: false };
jest.mock('../../src/dialer/native', () => ({
  quiet: () => {},
  Native: {
    prefs: () => (mockPhone.fail ? Promise.reject(new Error('no')) : new Promise((done) => (mockPhone.answer = done))),
    setBool: async () => true,
    setInt: async () => true,
    setString: async () => true,
  },
}));

import { getPref, loadPrefs, setPref } from '../../src/dialer/prefs';

test('a setting changed while the phone is being read stays changed, and a failed read forgets nothing', async () => {
  const first = loadPrefs();
  setPref('dial_tones', true);
  setPref('default_sim', null);
  mockPhone.answer!({ dial_tones: false, default_sim: 'one', dial_vibrate: false });
  await first;
  expect(getPref('dial_tones')).toBe(true);
  expect(getPref('default_sim')).toBeFalsy();
  expect(getPref('dial_vibrate')).toBe(false);
  mockPhone.fail = true;
  await loadPrefs();
  expect(getPref('dial_tones')).toBe(true);
  expect(getPref('dial_vibrate')).toBe(false);
});
