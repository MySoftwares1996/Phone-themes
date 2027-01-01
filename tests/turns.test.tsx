import { AppState, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { DEFAULT_LOCK, normalizeLock } from '../src/lockscreen/config';
import { wallpaperOf } from '../src/lockscreen/LockWallpaper';
import { backdropOf, useScenery } from '../src/scenery';
import { readHomeOptions } from '../src/settings/homeOptions';
import { tellPhoneWallpaper } from '../src/wallpaper/phone';
import { Swap, useReady } from '../src/wallpaper/Swap';
import { changeTurns, countUnlock, NO_TURNS, PACES, readTurns, stepOf, turnOf, type Turns } from '../src/wallpaper/turns';
import { wallpaperById } from '../src/wallpaper/wallpapers';

const mockSaved: Record<string, string> = {};
const mockTell = jest.fn();
jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: {
    getSetting: (k: string) => mockSaved[k] ?? null,
    setSetting: (k: string, v: string) => void (mockSaved[k] = v),
    setPhoneWallpaper: (...a: unknown[]) => mockTell(...a),
  },
}));

let mockCall = false;
jest.mock('../src/dialer/calls', () => ({ ...jest.requireActual('../src/dialer/calls'), callIsOn: () => mockCall }));

const PHOTO = 'file:///app/turn-1';
const IDS = ['glass-copper', 'petals-ocean', PHOTO, 'petals-fern', 'glass-burgundy'];
const at = (h: number, m = 0, day = 5) => new Date(2027, 0, day, h, m);
const of = (patch: Partial<Turns>): Turns => ({ ...NO_TURNS, ids: IDS, ...patch });

test('one after the other, as numbered, each for as long as was chosen', () => {
  const t = changeTurns(of({ ids: [IDS[0]] }), { ids: IDS }, at(9, 20));
  expect([9, 10, 11, 12, 13, 14].map((h) => turnOf(t, at(h)))).toEqual([...IDS, IDS[0]]);
  expect(turnOf(t, at(9, 59))).toBe(IDS[0]);
  const quarter = changeTurns(t, { pace: '15m' }, at(9, 20));
  expect([20, 29, 30, 45].map((m) => turnOf(quarter, at(9, m)))).toEqual([IDS[0], IDS[0], IDS[1], IDS[2]]);
  const daily = changeTurns(t, { pace: '1d' }, at(9));
  expect([turnOf(daily, at(23, 59)), turnOf(daily, at(0, 1, 6))]).toEqual([IDS[0], IDS[1]]);
});

test('what is up stays up as something about them is changed; taken out, the one after it comes', () => {
  for (const mixed of [false, true]) {
    for (const pace of PACES) {
      let t = changeTurns(of({ ids: [IDS[1]] }), { pace, mixed }, at(9));
      for (const id of IDS.filter((i) => i !== IDS[1])) t = changeTurns(t, { ids: [...t.ids, id] }, at(9));
      expect(turnOf(t, at(9))).toBe(IDS[1]);
      expect(turnOf(changeTurns(t, { mixed: !mixed }, at(9)), at(9))).toBe(IDS[1]);
      expect(turnOf(changeTurns(t, { ids: t.ids.filter((i) => i !== IDS[3]) }, at(9)), at(9))).toBe(IDS[1]);
    }
  }
  const t = changeTurns(of({}), {}, at(9));
  const up = turnOf(t, at(9));
  const next = IDS[(IDS.indexOf(up) + 1) % IDS.length];
  expect(turnOf(changeTurns(t, { ids: IDS.filter((i) => i !== up) }, at(9)), at(9))).toBe(next);
});

test('in mixed order every one has its turn before any comes again, and none comes twice running', () => {
  for (const n of [3, 4, 5]) {
    const t = of({ ids: IDS.slice(0, n), mixed: true, pace: '15m' });
    const all = Array.from({ length: n * 60 }, (_, i) => turnOf(t, new Date(i * 900_000)));
    const first = Math.ceil(stepOf('15m', new Date(0)) / n) * n - stepOf('15m', new Date(0));
    for (let r = first; r + n <= all.length; r += n) expect(new Set(all.slice(r, r + n)).size).toBe(n);
    for (let i = 1; i < all.length; i++) expect(all[i]).not.toBe(all[i - 1]);
    // Not the numbered order again and again.
    expect(new Set(Array.from({ length: 50 }, (_, r) => all.slice(first + r * n, first + r * n + n).join())).size).toBeGreaterThan(2);
  }
});

test('every unlock brings the next; the lock screen opened anew at once does not', () => {
  const clock = jest.spyOn(Date, 'now');
  const t = changeTurns(of({}), { pace: 'unlock', from: 0 }, at(9));
  const up = () => IDS.indexOf(turnOf(t, at(9)));
  const was = up();
  clock.mockReturnValue(1_000_000);
  countUnlock();
  expect(up()).toBe((was + 1) % 5);
  clock.mockReturnValue(1_001_000);
  countUnlock();
  expect(up()).toBe((was + 1) % 5);
  clock.mockReturnValue(1_010_000);
  countUnlock();
  expect(up()).toBe((was + 2) % 5);
  // Not while somebody is on the phone: Android's own wallpaper stays as it is until the call ends, and another photo was seen on each way home from it.
  clock.mockReturnValue(1_020_000);
  mockCall = true;
  countUnlock();
  expect(up()).toBe((was + 2) % 5);
  mockCall = false;
  // Kept over a restart.
  expect(mockSaved.wallpaperUnlocks).toBe('2');
  clock.mockRestore();
});

test('the home and the lock screen show the same one, a photo too', () => {
  const several = of({});
  const home = { theme: 'original' as const, ...readHomeOptions({ wallpaper: 'several', several }) };
  const lock = normalizeLock({ ...DEFAULT_LOCK, wallpaper: 'several', several });
  let photos = 0;
  for (let h = 0; h < 10; h++) {
    const a = backdropOf(home, at(h));
    const b = wallpaperOf(lock, at(h));
    expect(b.photo).toBe(a.photo);
    if (a.photo) photos++;
    else expect(b.picture).toBe(a.picture);
  }
  expect(photos).toBe(2);
});

test('what was saved is made good: nothing unknown, nothing twice, and none at all is no choice', () => {
  expect(readTurns({ ids: ['glass-copper', 'gone', 'glass-copper', 7, PHOTO], pace: 'weekly', mixed: 'yes', from: 1.5 })).toEqual({ ids: ['glass-copper', PHOTO], pace: '1h', mixed: false, from: 0 });
  expect(readHomeOptions({ wallpaper: 'several', several: { ids: ['gone'] } }).wallpaper).toBe('');
  expect(normalizeLock({ ...DEFAULT_LOCK, wallpaper: 'several' }).wallpaper).toBe('glass-burgundy');
  // Kept for the next time while one picture hangs alone.
  expect(readHomeOptions({ wallpaper: 'petals-rose', several: { ids: ['glass-copper'] } })).toMatchObject({ wallpaper: 'petals-rose', several: { ids: ['glass-copper'] } });
});

test('the phone’s own wallpaper is the one whose turn it is', () => {
  const tell = (id: string) => tellPhoneWallpaper({ picture: wallpaperById(id)!, photo: '' }, { width: 360, height: 791 });
  tell('glass-copper');
  tell('petals-ocean');
  expect(mockTell.mock.calls.map((c) => c[0])).toEqual(['glass-copper|360|791', 'petals-ocean|360|791']);
});

test('on a festival the turns go on, with its greeting; one picture makes way for the day’s', () => {
  jest.useFakeTimers({ now: new Date(2027, 0, 1, 9) });
  AppState.currentState = 'active';
  const seen: ReturnType<typeof useScenery>[] = [];
  function Look(home: Parameters<typeof useScenery>[0]) {
    seen.push(useScenery(home, new Date()));
    return null;
  }
  const several = changeTurns(of({ ids: ['glass-copper'] }), { ids: ['glass-copper', 'petals-ocean'] }, new Date());
  const home = { photo: '', several, festivals: true, theme: 'original' as const };
  let r!: ReactTestRenderer;
  act(() => void (r = create(<Look {...home} wallpaper="several" />)));
  expect([seen.at(-1)!.picture.id, seen.at(-1)!.greeting]).toEqual(['glass-copper', 'Happy New Year']);
  act(() => void jest.advanceTimersByTime(3_600_100));
  expect(seen.at(-1)!.picture.id).toBe('petals-ocean');
  act(() => r.update(<Look {...home} wallpaper="glass-copper" />));
  expect(seen.at(-1)!.picture.id).toBe('petals-violet');
  act(() => r.unmount());
  jest.useRealTimers();
});

test('also the phone’s own wallpaper: nothing changes on the home screen until the lock screen has come up in the dark', async () => {
  jest.useFakeTimers({ now: new Date(2027, 2, 5, 9) });
  AppState.currentState = 'active';
  mockSaved.lockScreenOn = 'on';
  let back: ((state: string) => void) | undefined;
  const listen = jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, hear: (state: string) => void) => {
    back = hear;
    return { remove: () => {} };
  }) as never);
  const seen: ReturnType<typeof useScenery>[] = [];
  function Look(home: Parameters<typeof useScenery>[0]) {
    seen.push(useScenery(home, new Date()));
    return null;
  }
  const several = changeTurns(of({ ids: ['glass-copper'] }), { ids: ['glass-copper', 'petals-ocean', 'petals-fern', 'glass-burgundy'] }, new Date());
  const home = { photo: '', several, festivals: false, phoneWallpaper: true, theme: 'original' as const, wallpaper: 'several' as const };
  const up = () => seen.at(-1)!.picture.id;
  let r!: ReactTestRenderer;
  act(() => void (r = create(<Look {...home} />)));
  // Its time is over while the screen is on, and after another app.
  act(() => void jest.advanceTimersByTime(3_600_100));
  act(() => back!('active'));
  act(() => r.update(<Look {...home} />));
  expect(up()).toBe('glass-copper');
  // Those who draw hear of it a moment later.
  await act(async () => countUnlock());
  expect(up()).toBe('petals-ocean');
  // No lock screen for two turns: the pictures do not stand still for good.
  act(() => void jest.advanceTimersByTime(2 * 3_600_000));
  act(() => back!('active'));
  expect(up()).toBe('glass-burgundy');
  act(() => r.unmount());
  listen.mockRestore();
  delete mockSaved.lockScreenOn;
  jest.useRealTimers();
});

test('different pictures: the lock screen never shows the home screen’s, and both come out of those chosen', () => {
  const ids = ['glass-copper', 'petals-ocean', 'petals-fern', 'glass-burgundy'];
  const lock = { wallpaper: 'same', photo: '', apart: true };
  const up = (config: Parameters<typeof wallpaperOf>[0], now: Date, since?: Date) => wallpaperOf(config, now, since).picture!.id;
  for (const mixed of [false, true]) {
    for (const many of [2, 3, 4]) {
      const several = changeTurns(of({ ids: [ids[0]] }), { ids: ids.slice(0, many), mixed }, at(0));
      mockSaved.launcherSettings = JSON.stringify({ wallpaper: 'several', several });
      for (let h = 0; h < 24; h++) {
        for (const config of [lock, { ...lock, wallpaper: 'several', several }]) {
          expect(ids.slice(0, many)).toContain(up(config, at(h)));
          expect(up(config, at(h))).not.toBe(turnOf(several, at(h)));
        }
        // Not chosen: the two screens show the same one.
        expect(up({ ...lock, apart: false }, at(h))).toBe(turnOf(several, at(h)));
      }
    }
  }
  // Also the phone’s own wallpaper, with the lock screen on: what was up as it came stays until the next lock.
  const several = changeTurns(of({ ids: [ids[0]] }), { ids: ids.slice(0, 2) }, at(9));
  mockSaved.launcherSettings = JSON.stringify({ wallpaper: 'several', several });
  mockSaved.lockScreenOn = 'on';
  expect(up(lock, at(10), at(9))).toBe(up(lock, at(9)));
  expect(up(lock, at(10), at(9))).not.toBe(turnOf(several, at(9)));
  delete mockSaved.lockScreenOn;
  expect(up(lock, at(10), at(9))).toBe(up(lock, at(10)));
  delete mockSaved.launcherSettings;
  expect(normalizeLock({ ...DEFAULT_LOCK, apart: true }).apart).toBe(true);
  expect(normalizeLock({ ...DEFAULT_LOCK, apart: undefined }).apart).toBe(false);
});

test('the next wallpaper waits until it has been read, and the one before goes only after it has come', () => {
  jest.useFakeTimers();
  const ready: Record<string, (() => void) | undefined> = {};
  function One({ of: name }: { of: string }) {
    ready[name] = useReady();
    return <Text>{name}</Text>;
  }
  const swap = (id: string) => <Swap id={id} of={id} parts={2} draw={(name) => <One of={name} />} />;
  let r!: ReactTestRenderer;
  const shown = () => r.root.findAllByType(One).map((n) => n.props.of);
  act(() => void (r = create(swap('a'))));
  expect(shown()).toEqual(['a']);
  act(() => r.update(swap('b')));
  expect(shown()).toEqual(['a', 'b']);
  act(() => ready.b?.());
  act(() => void jest.advanceTimersByTime(800));
  expect(shown()).toEqual(['a', 'b']);
  act(() => ready.b?.());
  act(() => void jest.advanceTimersByTime(1500));
  expect(shown()).toEqual(['b']);
  // One that never says so comes all the same.
  act(() => r.update(swap('c')));
  act(() => void jest.advanceTimersByTime(3000));
  expect(shown()).toEqual(['c']);
  act(() => r.unmount());
  jest.useRealTimers();
});
