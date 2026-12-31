// The choices for the status bar and the pill: what is kept is read safely, and means the same on the Android side.
jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));

import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { BAR_CHOICES, BATTERY_SIZES, PILL_KINDS, PLACES, readBarLook } from '../src/settings/barLook';
import { makeBackup, readBackup } from '../src/support/backup';
import { shared } from './helpers';

const kotlin = (file: string) => readFileSync(join(__dirname, '../modules/launcher-kit/android/src/main/java/expo/modules/launcherkit', file), 'utf8');
// What waits in pending/ for the next APK. Settings offers it only once the app says it can do it.
const pending = join(__dirname, '../pending');
const parked = readdirSync(pending).filter((f) => f.endsWith('.patch')).map((f) => readFileSync(join(pending, f), 'utf8').replace(/^[^+].*$/gm, '')).join('\n');
const NONE = readBarLook('');

test('nothing chosen is the look the owner approved', () => {
  expect(NONE).toEqual({
    ground: 'screen', percent: 'off', size: 'normal', battery: 'normal', apps: 'capsule', pill: 'always', length: 'normal', edge: 'thin', tap: 'card',
    speed: true, bluetooth: true, second: true, down: 0, hides: [],
  });
});

test('a damaged or unknown choice counts as not chosen, and spoils none of the others', () => {
  for (const text of ['{', 'null', '7', '[]', '"in"']) expect(readBarLook(text)).toEqual(NONE);
  const said = readBarLook(JSON.stringify({ percent: 'in', size: 'huge', speed: 'no', down: 99, hides: ['music', 'other', 3], tap: null }));
  expect(said).toEqual({ ...NONE, percent: 'in', hides: ['music'] });
});

test('the Android side knows every choice by the same word, and has the same first one', () => {
  const code = kotlin('BarLook.kt') + parked;
  expect(code).toContain('const val SETTING = "barLook"');
  for (const [name, all] of Object.entries(BAR_CHOICES)) {
    const known = code.match(new RegExp(`one\\("${name}", ([^)]*)\\)`))?.[1].split(', ').map((w) => JSON.parse(w) as string);
    expect(known?.toSorted()).toEqual([...all].sort());
    expect(known?.[0]).toBe(NONE[name as keyof typeof BAR_CHOICES]);
  }
  // The battery on the page is as large as the one in the bar.
  for (const [name, size] of Object.entries(BATTERY_SIZES)) if (size !== 1) expect(code).toMatch(new RegExp(`one\\("battery".*"${name}" -> ${size}f`));
  for (const name of ['speed', 'second']) expect(code).toContain(`said.optBoolean("${name}", true)`);
  const [low, high] = code.match(/"down".*coerceIn\((-?\d+)f, (-?\d+)f\)/)!.slice(1).map(Number);
  expect(Math.min(...PLACES)).toBeGreaterThanOrEqual(low);
  expect(Math.max(...PLACES)).toBeLessThanOrEqual(high);
  // "battery" waits in a patch for the next APK; `supportsLowBattery` hides it until then.
  for (const kind of PILL_KINDS) if (kind !== 'battery' || kotlin('LauncherKitModule.kt').includes('supportsLowBattery')) expect(kotlin('Running.kt')).toContain(`"${kind}"`);
  expect(kotlin('Running.kt')).toContain('"setting:pillSeen"');
  expect(kotlin('Running.kt')).toContain('"setting:pillHidden"');
});

test('they are in what "Save and restore" keeps', () => {
  shared.store.set('barLook', JSON.stringify({ ...NONE, percent: 'out' }));
  shared.store.set('pillHidden', '["com.example.player"]');
  const saved = readBackup(JSON.stringify(makeBackup(new Date(0))));
  expect(JSON.parse(saved!.data.barLook)).toMatchObject({ percent: 'out' });
  expect(saved!.data.pillHidden).toBe('["com.example.player"]');
});
