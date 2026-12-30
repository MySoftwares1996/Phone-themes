// A lakh of everything again, for what is newer: fingers on a busy phone, the recent apps, the Control Center's places,
// the volume bars, the wallpaper and the clock, and settings that were saved damaged. Each answer is worked out a second,
// plainer way.
import { PanResponder, type GestureResponderEvent, type PanResponderCallbacks } from 'react-native';

import { arrange, fitRows } from '../src/controlcenter/arrange';
import { readCcSettings, readOverrides, setOverride, type Overrides } from '../src/controlcenter/logic';
import { pageAfter } from '../src/controlcenter/row';
import { Sent } from '../src/controlcenter/sent';
import { CONTROLS } from '../src/controlcenter/tiles';
import { dragging } from '../src/design/dragging';
import { findSettings } from '../src/components/help/search';
import { CLOCK_MAX, CLOCK_MIN, clockText, normalizeLock, MAX_WIDGETS } from '../src/lockscreen/config';
import { closeAllRecents, closeRecent, hiddenRecents, lockedRecents, recentPackages, reopenRecent, toggleHiddenRecent, toggleLocked } from '../src/recents';
import { festivalOn, isWorkTime } from '../src/scenery';
import { BAR_CHOICES, PLACES, readBarLook } from '../src/settings/barLook';
import { readHomeOptions } from '../src/settings/homeOptions';
import { PICTURE_TALL, pictureOf, placeOf, readChoice, WALLPAPERS } from '../src/wallpaper/wallpapers';

const mockStore = new Map<string, string>();
const mockUsed: { list: { packageName: string; at: number }[]; allowed: boolean } = { list: [], allowed: true };
jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: {
    getSetting: (k: string) => mockStore.get(k) ?? '',
    setSetting: (k: string, v: string) => void mockStore.set(k, v),
    hasUsageAccess: () => mockUsed.allowed,
    getUsedApps: () => mockUsed.list,
    addListener: () => ({ remove: () => {} }),
  },
}));

const LAKH = 100_000;
/** The same "chance" at every run, so that a failure can be looked at again. */
function chance(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, below: (n: number) => Math.floor(next() * n), of: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] };
}
const r = chance(20261230);

type Told = { x: number; y: number; at: number };
/** React Native's own way of telling: `steps` of a finger's way, handed on in as few pieces as a busy phone does. */
function swipe(config: PanResponderCallbacks, steps: Told[]) {
  const pan = dragging(config).panHandlers;
  const touch = (now: Told, was: Told) =>
    ({
      nativeEvent: { pageX: now.x, pageY: now.y, timestamp: now.at, touches: [{}] },
      touchHistory: {
        numberActiveTouches: 1,
        indexOfSingleActiveTouch: 0,
        mostRecentTimeStamp: now.at,
        touchBank: [{ touchActive: true, startPageX: steps[0].x, startPageY: steps[0].y, startTimeStamp: steps[0].at, currentPageX: now.x, currentPageY: now.y, currentTimeStamp: now.at, previousPageX: was.x, previousPageY: was.y, previousTimeStamp: was.at }],
      },
    }) as unknown as GestureResponderEvent;
  let taken = false;
  const first = touch(steps[0], steps[0]);
  pan.onStartShouldSetResponderCapture!(first);
  if (pan.onStartShouldSetResponder!(first)) throw new Error('taken before it moved');
  for (let i = 1; i < steps.length - 1; i++) {
    const e = touch(steps[i], steps[i - 1]);
    if (!taken) {
      pan.onMoveShouldSetResponderCapture!(e);
      if (!pan.onMoveShouldSetResponder!(e)) continue;
      taken = true;
      pan.onResponderGrant!(e);
    } else pan.onResponderMove!(e);
  }
  const up = steps[steps.length - 1];
  if (taken) pan.onResponderRelease!(touch(up, up));
  return taken;
}

test('a lakh of swipes, told of smoothly or in one piece: none is lost, and none is made up', () => {
  expect(PanResponder.create).toBeDefined();
  const count = { lost: 0, quick: 0, small: 0 };
  let seen = { dx: 0, dy: 0, vy: 0, moves: 0 };
  let ended = false;
  const config: PanResponderCallbacks = {
    onMoveShouldSetPanResponder: (_, g) => g.dy < -8 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderGrant: () => (seen = { dx: 0, dy: 0, vy: 0, moves: 0 }),
    onPanResponderMove: (_, g) => (seen = { dx: g.dx, dy: g.dy, vy: g.vy, moves: seen.moves + 1 }),
    onPanResponderRelease: (_, g) => {
      ended = true;
      // What was drawn last is what is let go of.
      if (Math.abs(g.dy - seen.dy) > 0.001 && seen.moves > 0) throw new Error('jumps as it is let go');
      seen = { ...seen, dx: g.dx, dy: g.dy, vy: g.vy };
    },
  };
  for (let i = 0; i < LAKH; i++) {
    const far = 20 + r.next() * 600;
    const takes = 60 + r.next() * 500;
    const pieces = 1 + r.below(r.next() < 0.5 ? 3 : 30);
    const aside = (r.next() - 0.5) * 0.6 * far;
    const start = { x: 180, y: 700, at: 1000 + i * 1000 };
    const steps: Told[] = [start];
    for (let n = 1; n <= pieces; n++) steps.push({ x: 180 + (aside * n) / pieces, y: 700 - (far * n) / pieces, at: start.at + (takes * n) / pieces });
    const last = steps[steps.length - 1];
    const rests = r.next() < 0.2 ? 90 + r.next() * 500 : r.next() * 16;
    steps.push({ ...last, at: last.at + rests });
    ended = false;
    if (!swipe(config, steps) || !ended) throw new Error(`not taken: ${far} dp in ${pieces}`);
    // Whole, but for the little way before a gesture is taken for one.
    const missing = far + seen.dy;
    if (missing < -0.01 || missing > 32.01) throw new Error(`${far} dp in ${pieces} pieces came to ${-seen.dy}`);
    if (missing > 0.01) count.small++;
    if (rests > 80 && pieces > 1 && far / pieces <= 32 && seen.vy !== 0) throw new Error('thrown by a finger that lay still');
    if (pieces === 1 && far > 40) {
      count.quick++;
      if (Math.abs(seen.vy + far / (takes + rests)) > 0.001) throw new Error(`speed ${seen.vy} for ${far} in ${takes}`);
      if (seen.moves !== 1) throw new Error('its way was not drawn');
    }
    // The lock screen's own question: is it far enough to unlock?
    if (far > 142 + 32 && seen.dy > -142) count.lost++;
  }
  expect(count.lost).toBe(0);
  expect(count.quick).toBeGreaterThan(5000);
});

test('centres: a lakh of swipes lead one page at most, to the side of the finger, and stay in the row', () => {
  for (let i = 0; i < LAKH; i++) {
    const last = 1 + r.below(5);
    const page = r.below(last + 1);
    const dx = (r.next() - 0.5) * 720;
    const vx = (r.next() - 0.5) * 4;
    const to = pageAfter(page, dx, vx, 360, 0, last);
    if (to < 0 || to > last || Math.abs(to - page) > 1) throw new Error(`${page} to ${to} of ${last}`);
    if (to !== page && Math.sign(page - to) !== Math.sign(dx)) throw new Error('to the wrong side');
    // Clearly over, and not thrown back: it turns unless there is no page on that side.
    const wants = page + (dx < 0 ? 1 : -1);
    if (Math.abs(dx) > 100 && Math.sign(vx) === Math.sign(dx) && wants >= 0 && wants <= last && to !== wants) throw new Error('stayed');
  }
});

test('Control Center: whatever is put on or taken off, each button is there once and no place is empty', () => {
  const ids = CONTROLS.map((c) => c.id);
  for (let i = 0; i < LAKH / 2; i++) {
    const tiles = readCcSettings({ tiles: Array.from({ length: r.below(ids.length) }, () => (r.next() < 0.1 ? `app:com.x${r.below(9)}` : r.of(ids))) }).tiles;
    const height = 260 + r.below(520);
    const column = 56 + r.below(40);
    const { size, rows } = fitRows({ height, column, name: 14 + r.below(14), count: tiles.length });
    if (!(size > 0) || size > Math.min(column, 84) + 0.01 || size < column * 0.83 - 14 || rows < 1 || rows > 4) throw new Error(`${size} in ${rows} rows of ${height}`);
    const p = arrange(tiles, [], rows * 4);
    const all = [...p.large, ...p.small, ...p.beside.flat(), ...p.pages.flat()];
    if (new Set(all).size !== all.length) throw new Error(`twice: ${all}`);
    for (const id of tiles) if (!all.includes(id)) throw new Error(`${id} is gone`);
    if (all.some((id) => !tiles.includes(id) && !['vpn', 'location', 'ringer'].includes(id))) throw new Error('one that nobody chose');
    if (p.pages.slice(0, -1).some((page) => page.length !== rows * 4) || (p.pages.length > 1 && !p.pages[p.pages.length - 1].length)) throw new Error('an empty place');
    if (p.large.length + (p.small.length ? 1 : 0) > 4) throw new Error('more than four in the box');
  }
});

test('volume: after a lakh of drags the phone has the level the finger left', () => {
  const sent = new Sent();
  const phone: Record<string, number> = { media: 5, ring: 7, alarm: 11 };
  let told = 0;
  for (let i = 0; i < LAKH / 5; i++) {
    const name = r.of(['media', 'ring', 'alarm']);
    // What the page shows is read when the finger lifts, not while it moves.
    const shown = phone[name];
    let level = shown;
    for (let n = 1 + r.below(12); n > 0; n--) {
      level = r.next() < 0.3 ? shown : Math.max(0, Math.min(15, level + r.below(5) - 2));
      if (sent.isNew(name, level, shown)) {
        if (phone[name] === level) throw new Error('told what it has already');
        phone[name] = level;
        told++;
      }
    }
    if (phone[name] !== level) throw new Error(`${name} stays at ${phone[name]}, not ${level}`);
    sent.clear();
  }
  expect(told).toBeGreaterThan(1000);
});

test('recent apps: a lakh of opening, closing, locking and hiding', () => {
  mockStore.clear();
  const clock = jest.spyOn(Date, 'now');
  let now = 1_798_000_000_000;
  clock.mockImplementation(() => now);
  const names = Array.from({ length: 45 }, (_, i) => (i === 0 ? 'launcherkit.dialer' : `com.app${i}${i % 9 ? '' : '@10'}`));
  const opened = new Map<string, number>();
  const open = new Set<string>();
  const locked = new Set<string>();
  const hidden = new Set<string>();
  const flip = (set: Set<string>, name: string) => void (set.has(name) ? set.delete(name) : set.add(name));
  for (let i = 0; i < LAKH / 5; i++) {
    now += 1 + r.below(60_000);
    const name = r.of(names);
    const what = r.next();
    if (what < 0.55) {
      opened.set(name, now);
      open.add(name);
      reopenRecent(name);
      mockUsed.list = [...opened].map(([packageName, at]) => ({ packageName, at })).sort((a, b) => b.at - a.at);
    } else if (what < 0.8) {
      if (open.delete(name)) closeRecent(name);
    } else if (what < 0.9) {
      toggleLocked(name);
      flip(locked, name);
    } else if (what < 0.98) {
      toggleHiddenRecent(name);
      flip(hidden, name);
    } else {
      closeAllRecents();
      for (const n of open) if (!locked.has(n)) open.delete(n);
    }
    const want = [...open].sort((a, b) => opened.get(b)! - opened.get(a)!);
    if (recentPackages().join() !== want.join()) throw new Error(`step ${i}: ${recentPackages()} for ${want}`);
    if (i % 50 === 0) {
      expect(new Set(lockedRecents())).toEqual(locked);
      expect(new Set(hiddenRecents())).toEqual(hidden);
    }
  }
  // Damaged in the store: the list still opens.
  for (const bad of ['{', 'null', '7', '"x"', '[1,null,"com.app1"]', '{"a":']) {
    for (const key of ['recentsClosed', 'recentsClosedAt', 'recentsLocked', 'recentsHidden']) mockStore.set(key, bad);
    expect(recentPackages().length).toBeGreaterThan(0);
    closeRecent('com.app1');
    toggleLocked('com.app2');
    expect(lockedRecents()).toContain('com.app2');
  }
  clock.mockRestore();
});

/** Anything a damaged or much older save may hold. */
const junk = (): unknown => r.of([undefined, null, true, false, 0, -1, 1e9, '', 'x', '4', 'constructor', '__proto__', 'toString', [], [null, 3, 'weather', 'weather'], {}, { length: 3 }, 'photo', 'day', 'same', 120, 0.4]);

test('settings: a lakh of damaged saves all come out whole, and the same when read again', () => {
  const homeKeys = Object.keys(readHomeOptions({}));
  const lockKeys = Object.keys(normalizeLock(null)) as (keyof ReturnType<typeof normalizeLock>)[];
  const barKeys = [...Object.keys(BAR_CHOICES), 'speed', 'second', 'tells', 'down', 'hides'];
  const some = (keys: readonly string[]) => Object.fromEntries(keys.filter(() => r.next() < 0.5).map((k) => [k, junk()]));
  for (let i = 0; i < LAKH / 4; i++) {
    const home = readHomeOptions(some(homeKeys));
    if (homeKeys.some((k) => home[k as keyof typeof home] === undefined)) throw new Error('a setting is missing');
    if (JSON.stringify(readHomeOptions(JSON.parse(JSON.stringify(home)))) !== JSON.stringify(home)) throw new Error(`changes: ${JSON.stringify(home)}`);
    const lock = normalizeLock(some(lockKeys));
    if (lockKeys.some((k) => lock[k] === undefined || Number.isNaN(lock[k]))) throw new Error('part of the lock screen is missing');
    if (lock.clockSize < CLOCK_MIN || lock.clockSize > CLOCK_MAX || lock.widgets.length > MAX_WIDGETS || new Set(lock.widgets).size !== lock.widgets.length) throw new Error(JSON.stringify(lock));
    if (JSON.stringify(normalizeLock(JSON.parse(JSON.stringify(lock)))) !== JSON.stringify(lock)) throw new Error('changes when it is read again');
    const bar = readBarLook(r.next() < 0.1 ? r.of(['{', '[]', 'null', '3', '"a"', '']) : JSON.stringify(some(barKeys)));
    for (const [k, all] of Object.entries(BAR_CHOICES)) if (!(all as readonly string[]).includes(bar[k as keyof typeof BAR_CHOICES])) throw new Error(`bar: ${k}`);
    if (!(PLACES as readonly number[]).includes(bar.down) || JSON.stringify(readBarLook(JSON.stringify(bar))) !== JSON.stringify(bar)) throw new Error('bar');
    const picture = readChoice(junk());
    if (picture !== null && !pictureOf(picture)) throw new Error('no such picture');
  }
});

test('corrections by hand: the newest five hundred stay, whatever came before', () => {
  let all: Overrides = readOverrides([]);
  for (let id = 1; id <= 3000; id++) all = setOverride(all, id, { priority: 'high' });
  all = setOverride(all, 2999, { category: 'office' });
  expect(Object.keys(all)).toHaveLength(500);
  expect(all[2999]).toEqual({ priority: 'high', category: 'office' });
  expect(all[2501]).toBeDefined();
  expect(all[2500]).toBeUndefined();
});

test('wallpaper: on every screen and with every clock it covers the whole screen, and never hides the time', () => {
  for (let i = 0; i < LAKH; i++) {
    const [width, height] = [280 + r.below(700), 480 + r.below(900)];
    const top = 40 + r.below(height / 2);
    const clock = r.next() < 0.15 ? null : { top, foot: top + 30 + r.below(260) };
    const w = r.of(WALLPAPERS);
    const p = placeOf(w, width, height, clock);
    if (p.top > 0 || p.left > 0 || p.top + p.height < height || p.left + p.width < width) throw new Error(`${w.id} leaves an edge at ${width}x${height}`);
    if (Math.abs(p.height - p.width * PICTURE_TALL) > 0.01) throw new Error('out of shape');
    if (clock && p.meets && clock.foot - (p.top + w.crest * p.width) > (clock.foot - clock.top) * 0.24 + 2.01) throw new Error(`${w.id} hides the time`);
  }
});

test('the clock, the hour of the wallpaper, festivals and work time, for a lakh of moments', () => {
  const from = new Date('2026-01-01T00:00:00').getTime();
  for (let i = 0; i < LAKH; i++) {
    const now = new Date(from + i * 13 * 60_000);
    const [h, m] = [now.getHours(), now.getMinutes()];
    const text = clockText(now, { hour24: i % 2 === 0, leadingZero: i % 3 === 0 });
    const [a, b] = text.split(':');
    if (Number(b) !== m || b.length !== 2 || (i % 2 === 0 ? Number(a) !== h : Number(a) !== (h % 12 || 12)) || (i % 3 === 0 && a.length !== 2)) throw new Error(`${text} at ${now}`);
    if (!pictureOf('shuffle', now) || !pictureOf('day', now)) throw new Error('no picture');
    const day = festivalOn(now, null)?.greeting;
    const date = `${now.getMonth() + 1}/${now.getDate()}`;
    const want = { '1/1': 'Happy New Year', '1/26': 'Happy Republic Day', '8/15': 'Happy Independence Day', '12/25': 'Merry Christmas' }[date];
    if (day !== want) throw new Error(`${date}: ${day}`);
    const work = isWorkTime({ workScreen: true, workFrom: 9, workTo: 18, workSaturday: i % 5 === 0 }, now);
    const d = now.getDay();
    if (work !== (h >= 9 && h < 18 && d !== 0 && (d !== 6 || i % 5 === 0))) throw new Error(`work at ${now}`);
  }
});

test('search in Settings: every page is found by its own name, and by any of its words', () => {
  const words = ['wallpaper', 'battery', 'pill', 'clock', 'swipe', 'hide', 'font', 'recent', 'backup', 'sos', 'kb/s', 'dark', 'icons', 'x', '', '  ', '%'];
  for (let i = 0; i < 20_000; i++) {
    const query = `${r.of(words)} ${r.next() < 0.5 ? r.of(words) : ''}`;
    const typed = query.split(/\s+/).filter(Boolean);
    for (const e of findSettings(query)) if (!typed.every((w) => `${e.title} ${e.words}`.toLowerCase().includes(w))) throw new Error(`${e.title} for ${query}`);
  }
  for (const e of findSettings('a')) expect(findSettings(e.title.toUpperCase()).some((x) => x.title === e.title)).toBe(true);
  expect(findSettings('   ')).toEqual([]);
});
