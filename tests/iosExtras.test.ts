import { findSettings } from '../src/components/help/search';
import { normalizeLock } from '../src/lockscreen/config';
import { wallpaperOf } from '../src/lockscreen/LockWallpaper';
import { PANEL_CLEAR_MAX, readHomeOptions } from '../src/settings/homeOptions';

const found = (query: string, has?: Parameters<typeof findSettings>[1]) => findSettings(query, has).map((e) => e.title);

test('settings search needs every typed word', () => {
  expect(found('bank')).toEqual(['Bank mode', 'Money card']);
  expect(found('lock torch')).toEqual(['Lock screen']);
  expect(found('   ')).toEqual([]);
  expect(found('zzz')).toEqual([]);
});

test('settings search puts what is called that before what only has to do with it', () => {
  expect(found('notification')).toEqual(['Lock screen notifications', 'Notification Center', 'Notification history', 'Notification icons']);
  expect(found('wallpaper')).toEqual(['Wallpaper', 'Live weather', 'Lock screen', 'Behind the bar']);
  expect(found('battery')).toEqual(['Battery percentage', 'Battery size', 'Bluetooth battery', 'iPhone status bar', 'Charging', 'Phone check']);
});

test('settings search finds each choice for the status bar and the pill, where there is that bar', () => {
  expect(found('%')).toEqual(['Battery percentage', 'Charging']);
  expect(found('battery inside')).toEqual(['Battery percentage']);
  // An app that draws the battery in one size only does not offer three.
  expect(found('battery', { batterySize: false, bluetoothBattery: false })).toEqual(['Battery percentage', 'iPhone status bar', 'Charging', 'Phone check']);
  // The Control Center can be see-through too.
  expect(found('transparent')).toEqual(['Behind the bar', 'Status bar background', 'Control Center']);
  expect(found('transparent', { blackBar: false })).toEqual(['Behind the bar', 'Control Center']);
  expect(found('free room')).toEqual(['Empty space']);
  expect(found('free room', { barRoom: false })).toEqual([]);
  expect(found('speed')).toEqual(['Highest screen speed', 'Internet speed', 'Movement and touch']);
  expect(found('speed', { screenSpeed: false })).toEqual(['Internet speed', 'Movement and touch']);
  expect(found('dynamic island')).toEqual(['Black pill', 'Apps in the pill']);
  expect(found('timer')).toEqual(['Black pill']);
  expect(found('pill')).toEqual(['Black pill', 'Apps in the pill']);
  expect(found('pill', { statusBar: false })).toEqual([]);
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
  const at = (ms: number) => wallpaperOf(config, new Date(ms)).picture!.id;
  expect(new Set(Array.from({ length: 10 }, (_, hour) => at(hour * 3_600_000))).size).toBe(10);
  expect(at(0)).toBe(at(3_599_999));
});

test('search finds the charging animation, and offers no page the phone has not got', () => {
  expect(found('charging')).toEqual(['Charging', 'Charging clock']);
  expect(found('charging', { extras: false })).toEqual(['Charging']);
  expect(found('charging', { charging: false, extras: false })).toEqual([]);
  expect(found('lock screen', { lock: false })).toEqual([]);
  expect(found('control center')).toEqual(['Control Center', 'Control Center buttons']);
  expect(found('control center', { control: false })).toEqual([]);
});
