import { findSettings } from '../src/components/help/search';
import { normalizeLock } from '../src/lockscreen/config';
import { wallpaperOf } from '../src/lockscreen/LockScreen';
import { PANEL_CLEAR_MAX, readHomeOptions } from '../src/settings/homeOptions';

test('settings search needs every typed word', () => {
  expect(findSettings('bank').map((e) => e.page)).toEqual(['check']);
  expect(findSettings('lock clock').map((e) => e.page)).toEqual(['lock']);
  expect(findSettings('   ')).toEqual([]);
  expect(findSettings('zzz')).toEqual([]);
});

test('see-through stays within its limits', () => {
  expect(readHomeOptions({}).panelClear).toBe(0);
  expect(readHomeOptions({}).panelBlur).toBe('medium');
  expect(readHomeOptions({ panelBlur: 'strong' }).panelBlur).toBe('strong');
  expect(readHomeOptions({ panelBlur: 'huge' }).panelBlur).toBe('medium');
  expect(readHomeOptions({ panelClear: PANEL_CLEAR_MAX }).panelClear).toBe(PANEL_CLEAR_MAX);
  expect(readHomeOptions({ panelClear: 1 }).panelClear).toBe(0);
});

test('shuffle is kept and changes each hour', () => {
  const config = normalizeLock({ wallpaper: 'shuffle', version: 4 });
  expect(config.wallpaper).toBe('shuffle');
  expect(wallpaperOf(config, 0).colors).not.toEqual(wallpaperOf(config, 4 * 3_600_000).colors);
  expect(wallpaperOf(config, 0).colors).toEqual(wallpaperOf(config, 3_599_999).colors);
});

test('search finds the charging animation, and offers no page the phone has not got', () => {
  expect(findSettings('charging').map((e) => e.page)).toEqual([null]);
  expect(findSettings('lock', { lock: false, control: true })).toEqual([]);
  expect(findSettings('volume', { lock: true, control: false })).toEqual([]);
});
