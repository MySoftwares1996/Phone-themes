import { hotspotOn } from '../src/pixel/hotspot';
import type { AppNotification } from '../modules/launcher-kit';

const n = (over: Partial<AppNotification>): AppNotification => ({
  key: 'k',
  packageName: 'x.y',
  appLabel: 'X',
  title: '',
  text: '',
  postTime: 0,
  clearable: true,
  ...over,
});

test("the phone's 'Wi-Fi sharing turned on' notification means the hotspot is on", () => {
  expect(hotspotOn([n({ title: 'Wi-Fi sharing turned on', text: 'Tap to set up.', ongoing: true, clearable: false })])).toBe(true);
});

test('other wordings for the same thing', () => {
  expect(hotspotOn([n({ title: 'Portable hotspot is active', ongoing: true })])).toBe(true);
  expect(hotspotOn([n({ title: 'Tethering or hotspot active', ongoing: true })])).toBe(true);
  expect(hotspotOn([n({ title: 'Mobile hotspot', clearable: false })])).toBe(true);
});

test('a swipeable message about hotspots is not the hotspot being on', () => {
  expect(hotspotOn([n({ title: 'Hotspot data plan expires soon', clearable: true })])).toBe(false);
});

test('"turned off" and errors do not count', () => {
  expect(hotspotOn([n({ title: 'Wi-Fi sharing turned off', ongoing: true })])).toBe(false);
  expect(hotspotOn([n({ title: "Hotspot couldn't start", ongoing: true })])).toBe(false);
});

test('unrelated notifications and an empty list', () => {
  expect(hotspotOn([])).toBe(false);
  expect(hotspotOn([n({ title: 'In office', text: 'Logout 7:44 PM', ongoing: true }), n({ title: 'good morning' })])).toBe(false);
});
