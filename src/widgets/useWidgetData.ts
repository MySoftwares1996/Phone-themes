import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, PermissionsAndroid, Platform, ToastAndroid } from 'react-native';

import { LauncherKit, type CalendarEvent, type Contact, type NowPlaying, type PhoneStatus, type RecentCall } from '../../modules/launcher-kit';
import type { RoughLocation } from '../../modules/launcher-kit/src/LauncherKit.types';
import { whenCalm } from '../design/calm';
import { onNotificationsChanged, onStatusChanged } from '../hooks/changeEvents';
import { noted } from '../support/errorLog';

/** Re-run `load` every `ms` while `active`, and when the launcher comes back to the front. */
function usePoll(active: boolean, ms: number, load: () => void) {
  useEffect(() => {
    if (!active) return;
    const first = setTimeout(load, 0);
    // Nothing is on screen while the launcher is in the background: skip those ticks.
    const id = setInterval(() => AppState.currentState === 'active' && load(), ms);
    let stop: (() => void) | undefined;
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      stop?.();
      stop = whenCalm(load);
    });
    return () => {
      stop?.();
      clearTimeout(first);
      clearInterval(id);
      sub.remove();
    };
  }, [active, ms, load]);
}

const PERMISSION = {
  location: PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
  calendar: PermissionsAndroid.PERMISSIONS.READ_CALENDAR,
  contacts: PermissionsAndroid.PERMISSIONS.READ_CONTACTS,
  calls: PermissionsAndroid.PERMISSIONS.READ_CALL_LOG,
};

/** Whether the widget may read this; with `ask`, Android's own question is shown first when it may not yet. */
export async function ensure(kind: keyof typeof PERMISSION, ask: boolean) {
  if (Platform.OS !== 'android' || !LauncherKit) return false;
  const permission = PERMISSION[kind];
  if (await PermissionsAndroid.check(permission)) return true;
  if (!ask) return false;
  if (kind === 'location' || kind === 'calendar') {
    return (await PermissionsAndroid.request(permission)) === PermissionsAndroid.RESULTS.GRANTED;
  }
  // These two also call with one tap. Refused, a tap opens the phone's dial pad with the number instead.
  const answers = await PermissionsAndroid.requestMultiple([permission, PermissionsAndroid.PERMISSIONS.CALL_PHONE]);
  return answers[permission] === PermissionsAndroid.RESULTS.GRANTED;
}

// ---- Weather (Open-Meteo, no account needed) ----

/** How old a saved reading is, in words, once it is an hour old or more; null while it is fresh. */
export function weatherAge(at: number, now: number): string | null {
  const hours = Math.floor((now - at) / 3600_000);
  if (!(hours >= 1)) return null;
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

/** The few places that use °F; everywhere else °C. */
const FAHRENHEIT_REGIONS = new Set(['US', 'LR', 'MM', 'BS', 'BZ', 'KY', 'PW']);
function usesFahrenheit() {
  try {
    const region = new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale).maximize().region;
    return !!region && FAHRENHEIT_REGIONS.has(region);
  } catch {
    return false;
  }
}

/** One hour of the forecast: the hour of day (0–23) there, its temperature and weather. */
export type WeatherHour = { hour: number; temp: number; code: number; day: boolean };
export type Weather = {
  place: string | null;
  temp: number;
  high: number;
  low: number;
  code: number;
  at: number;
  /** Daylight now. Missing in readings saved by older versions. */
  day?: boolean;
  /** Now and the next 4 hours. Missing in readings saved by older versions. */
  hours?: WeatherHour[];
  /** Tomorrow's high. Missing in readings saved by older versions. */
  tomorrow?: number;
};
type WeatherState =
  | { kind: 'unavailable' }
  | { kind: 'needs-permission' }
  | { kind: 'loading' }
  | { kind: 'no-location' }
  | { kind: 'error' }
  | { kind: 'ready'; weather: Weather };

/** Per unit, so a cached °C reading is never shown as °F. */
const weatherKey = () => `weatherCache:${usesFahrenheit() ? 'f' : 'c'}`;
const WEATHER_MAX_AGE = 30 * 60 * 1000;

/** The last weather reading saved on the phone (no network, no location), or null. */
function cachedWeather(): Weather | null {
  try {
    const raw = LauncherKit?.getSetting(weatherKey());
    return raw ? (JSON.parse(raw) as Weather) : null;
  } catch {
    return null;
  }
}

/**
 * Where the weather is read for, kept for a few hours: Android puts a blue dot beside the battery each time an app
 * looks at the phone's location, and the lock screen did so nearly every time the phone was woken.
 */
const PLACE_KEY = 'weatherPlace';
const PLACE_MAX_AGE = 3 * 3600_000;
type KeptPlace = RoughLocation & { at: number };

function keptPlace(): KeptPlace | null {
  try {
    return JSON.parse(LauncherKit?.getSetting(PLACE_KEY) || 'null') as KeptPlace | null;
  } catch {
    // Damaged: read anew.
    return null;
  }
}

async function placeNow(again: boolean): Promise<RoughLocation | null> {
  const kept = keptPlace();
  if (!again && kept && Math.abs(Date.now() - kept.at) < PLACE_MAX_AGE) return kept;
  const found = (await LauncherKit?.getLocationAsync().catch(() => null)) ?? null;
  if (found) LauncherKit?.setSetting(PLACE_KEY, JSON.stringify({ ...found, at: Date.now() }));
  return found ?? kept;
}

export function useWeather(active: boolean) {
  const [state, setState] = useState<WeatherState>(() => {
    if (!LauncherKit) return { kind: 'unavailable' };
    const cached = cachedWeather();
    return cached ? { kind: 'ready', weather: cached } : { kind: 'loading' };
  });

  const loadWeather = useCallback(async (ask: boolean) => {
    if (!LauncherKit) return;
    const cached = cachedWeather();
    if (!ask && cached && Date.now() - cached.at < WEATHER_MAX_AGE) {
      setState({ kind: 'ready', weather: cached });
      return;
    }
    if (!(await ensure('location', ask))) {
      setState(cached ? { kind: 'ready', weather: cached } : { kind: 'needs-permission' });
      return;
    }
    const loc = await placeNow(ask);
    if (!loc) {
      setState(cached ? { kind: 'ready', weather: cached } : { kind: 'no-location' });
      return;
    }
    try {
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude.toFixed(3)}&longitude=${loc.longitude.toFixed(3)}` +
        '&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,weather_code,is_day' +
        '&daily=temperature_2m_max,temperature_2m_min&forecast_days=2&timezone=auto' +
        `&temperature_unit=${usesFahrenheit() ? 'fahrenheit' : 'celsius'}`;
      // A stalled connection must not leave the widget on "loading" for ever.
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), 12000);
      let json;
      try {
        const res = await fetch(url, { signal: abort.signal });
        if (!res.ok) throw new Error(`weather ${res.status}`);
        json = await res.json();
      } finally {
        clearTimeout(timer);
      }
      const weather: Weather = {
        place: loc.place,
        temp: Math.round(json.current.temperature_2m),
        code: json.current.weather_code,
        high: Math.round(json.daily.temperature_2m_max[0]),
        low: Math.round(json.daily.temperature_2m_min[0]),
        at: Date.now(),
        day: json.current.is_day !== 0,
        hours: nextHours(json),
        tomorrow: json.daily.temperature_2m_max[1] == null ? undefined : Math.round(json.daily.temperature_2m_max[1]),
      };
      LauncherKit.setSetting(weatherKey(), JSON.stringify(weather));
      setState({ kind: 'ready', weather });
    } catch {
      setState(cached ? { kind: 'ready', weather: cached } : { kind: 'error' });
    }
  }, []);

  const busy = useRef(false);
  const load = useCallback(async (ask = false) => {
    // A tap that asks for permission is never dropped because a quiet refresh is still running.
    if (!LauncherKit || (busy.current && !ask)) return;
    busy.current = true;
    try {
      await loadWeather(ask);
    } finally {
      busy.current = false;
    }
  }, [loadWeather]);

  const poll = useCallback(() => void load(false), [load]);
  usePoll(active, 10 * 60 * 1000, poll);

  return { state, request: () => void load(true) };
}

type HourlyJson = {
  current?: { time?: string };
  hourly?: { time?: string[]; temperature_2m?: number[]; weather_code?: number[]; is_day?: number[] };
};

/** This hour and the next 4, from Open-Meteo's hourly lists (times are local to the place, like current.time). */
function nextHours(json: HourlyJson): WeatherHour[] {
  const h = json.hourly;
  const now = json.current?.time?.slice(0, 13);
  if (!h?.time || !h.temperature_2m || !h.weather_code || !now) return [];
  const start = h.time.findIndex((t) => t.slice(0, 13) === now);
  if (start < 0) return [];
  const out: WeatherHour[] = [];
  for (let i = start; i < Math.min(start + 5, h.time.length); i++) {
    out.push({
      hour: Number(h.time[i].slice(11, 13)),
      temp: Math.round(h.temperature_2m[i]),
      code: h.weather_code[i],
      day: (h.is_day?.[i] ?? 1) !== 0,
    });
  }
  return out;
}

/** WMO weather code → icon and words. At night clear skies get the moon. */
export function describeWeather(code: number, day = true): { icon: string; label: string } {
  if (code === 0) return { icon: day ? 'sunny' : 'moon', label: 'Clear' };
  if (code <= 2) return { icon: day ? 'partly-sunny' : 'cloudy-night', label: 'Partly cloudy' };
  if (code === 3) return { icon: 'cloudy', label: 'Cloudy' };
  if (code <= 48) return { icon: 'cloudy', label: 'Fog' };
  if (code <= 57) return { icon: 'rainy', label: 'Drizzle' };
  if (code <= 67) return { icon: 'rainy', label: 'Rain' };
  if (code <= 77) return { icon: 'snow', label: 'Snow' };
  if (code <= 82) return { icon: 'rainy', label: 'Showers' };
  if (code <= 86) return { icon: 'snow', label: 'Snow showers' };
  return { icon: 'thunderstorm', label: 'Thunderstorm' };
}

// ---- Calendar ----

type CalendarState =
  | { kind: 'unavailable' | 'needs-permission' | 'loading' }
  | { kind: 'ready'; event: CalendarEvent | null };

/**
 * An all-day event is stored from midnight to midnight UTC, so east of London it still "runs" for some hours into
 * the next day (until 5:30 am in India). True when its last day is already past here.
 */
export function isOverAllDay(event: CalendarEvent, now: Date) {
  if (!event.allDay) return false;
  const two = (n: number) => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  return new Date(event.end - 1).toISOString().slice(0, 10) < today;
}

export function useNextEvent(active: boolean) {
  const [state, setState] = useState<CalendarState>(() => ({ kind: LauncherKit ? 'loading' : 'unavailable' }));

  const load = useCallback(async (ask = false) => {
    if (!LauncherKit) return;
    if (!(await ensure('calendar', ask))) {
      setState({ kind: 'needs-permission' });
      return;
    }
    try {
      const event = await LauncherKit.getNextEventAsync();
      setState({ kind: 'ready', event: event && !isOverAllDay(event, new Date()) ? event : null });
    } catch {
      setState({ kind: 'ready', event: null });
    }
  }, []);

  const poll = useCallback(() => void load(false), [load]);
  usePoll(active, 5 * 60 * 1000, poll);

  return { state, request: () => void load(true) };
}

// ---- Contacts and calls ----

/** A list read when the widget comes into view: undefined until known, null while it is not allowed. */
function useAllowed<T>(active: boolean, kind: 'contacts' | 'calls', get: () => Promise<T[]> | undefined) {
  const [items, setItems] = useState<T[] | null>();
  const load = useCallback(
    async (ask = false) => {
      try {
        setItems((await ensure(kind, ask)) ? ((await get()) ?? []) : null);
      } catch (e) {
        noted('Widgets')(e);
        setItems((shown) => shown ?? []);
      }
    },
    [kind, get],
  );
  const poll = useCallback(() => void load(false), [load]);
  usePoll(active, 5 * 60 * 1000, poll);
  return { items, request: () => void load(true) };
}

const readContacts = () => LauncherKit?.getContactsAsync();
const readCalls = () => LauncherKit?.getRecentCallsAsync(8);

/** The starred contacts, or the first ones by name when none is starred. */
export function useFavourites(active: boolean) {
  const { items, request } = useAllowed<Contact>(active, 'contacts', readContacts);
  const starred = items?.filter((c) => c.starred);
  return { people: starred?.length ? starred.slice(0, 4) : items && items.slice(0, 4), request };
}

/** The latest calls, newest first. */
export function useRecentCalls(active: boolean) {
  const { items, request } = useAllowed<RecentCall>(active, 'calls', readCalls);
  return { calls: items, request };
}

// ---- Now playing ----

type LastMusic = { packageName: string; title: string };
const LAST_MUSIC_KEY = 'lastMusic';
let lastMusicMemo: string | null = null;

/** Saved only when it changes, so the poll doesn't write to storage each time. */
function rememberMusic(p: NowPlaying) {
  const value = JSON.stringify({ packageName: p.packageName, title: p.title ?? '' });
  if (value === lastMusicMemo) return;
  lastMusicMemo = value;
  try {
    LauncherKit?.setSetting(LAST_MUSIC_KEY, value);
  } catch (e) {
    noted('Widgets')(e);
  }
}

/** The app and song that played last, for the "Resume" card when nothing is playing. */
export function lastMusic(): LastMusic | null {
  try {
    const raw = lastMusicMemo ?? LauncherKit?.getSetting(LAST_MUSIC_KEY);
    return raw ? (JSON.parse(raw) as LastMusic) : null;
  } catch {
    return null;
  }
}

/** What was read last, whichever place read it: a page that opens begins with that, not with "Not playing" for a moment. */
const music: { last: { access: boolean | null; playing: NowPlaying | null } } = { last: { access: null, playing: null } };

/** `ahead`: read once before it is `active` too, for a page that is made ready out of sight. */
export function useNowPlaying(active: boolean, ahead = false) {
  const [state, setState] = useState(() => music.last);

  const load = useCallback(() => {
    if (!LauncherKit) return;
    try {
      const access = LauncherKit.hasNotificationAccess();
      const found = access ? LauncherKit.getNowPlaying() : null;
      // An app can leave an empty player behind (Google's voice search does): paused with no song is nothing playing.
      const playing = found && (found.playing || found.title?.trim()) ? found : null;
      if (playing?.packageName) rememberMusic(playing);
      // The same song in the same state: keep what is there, so nothing redraws at every look.
      const { last } = music;
      if (last.access !== access || JSON.stringify(last.playing) !== JSON.stringify(playing)) music.last = { access, playing };
      setState(music.last);
    } catch {
      // The notification listener is reconnecting: keep what is shown.
    }
  }, []);
  // A player's own notification changes with every song and every pause: that is heard at once, the timer is for the rest.
  usePoll(active, 4000, load);
  useEffect(() => (active ? onNotificationsChanged(load) : undefined), [active, load]);
  const early = ahead && !active;
  useEffect(() => {
    if (!early) return;
    const first = setTimeout(load, 0);
    return () => clearTimeout(first);
  }, [early, load]);

  const control = (action: 'play' | 'pause' | 'next' | 'previous') => {
    LauncherKit?.mediaControl(action);
    setTimeout(load, 300);
  };

  return { ...state, control, requestAccess: () => LauncherKit?.requestNotificationAccess() };
}

// ---- Battery ----

/** Where this discharge started (level and time), saved so the estimate survives the launcher restarting. */
type DrainStart = { level: number; at: number };
const DRAIN_KEY = 'batteryDrain';

function readDrain(): DrainStart | null {
  try {
    const raw = LauncherKit?.getSetting(DRAIN_KEY);
    return raw ? (JSON.parse(raw) as DrainStart) : null;
  } catch {
    return null;
  }
}

/**
 * Rough hours left from how fast the battery has dropped since it was last unplugged: null until it has
 * dropped at least 3% over 20 minutes or more, or while charging. Readings older than 12 hours start over.
 */
function hoursLeft(level: number | null, charging: boolean | undefined, now: number): number | null {
  if (level == null) return null;
  let start = readDrain();
  if (charging || !start || level > start.level || now - start.at > 12 * 3600_000) {
    start = { level, at: now };
    try {
      LauncherKit?.setSetting(DRAIN_KEY, JSON.stringify(start));
    } catch (e) {
      noted('Widgets')(e);
    }
    return null;
  }
  const dropped = start.level - level;
  const hours = (now - start.at) / 3600_000;
  if (charging || dropped < 3 || hours < 1 / 3) return null;
  return Math.max(0, Math.round(level / (dropped / hours)));
}

type BatteryStatus = Pick<PhoneStatus, 'batteryLevel' | 'charging'> & {
  /** Earbuds' level (0–100), or null with none connected. */
  buds: number | null;
  /** Rough hours left, or null when it can't be told yet. */
  hoursLeft: number | null;
};

export function useBattery(active: boolean) {
  const [status, setStatus] = useState<BatteryStatus | null>(null);
  const load = useCallback(() => {
    try {
      const s = LauncherKit?.getPhoneStatus();
      if (!s) return;
      let buds: number | null = null;
      try {
        const b = LauncherKit?.getBudsBattery();
        buds = typeof b === 'number' && b >= 0 && b <= 100 ? b : null;
      } catch {
        buds = null;
      }
      setStatus({
        batteryLevel: s.batteryLevel,
        charging: s.charging,
        buds,
        hoursLeft: hoursLeft(s.batteryLevel, s.charging, Date.now()),
      });
    } catch (e) {
      noted('Widgets')(e);
    }
  }, []);
  usePoll(active, 30000, load);
  // As the phone tells of it: left to the timer, the widget said another number than the status bar for a while.
  useEffect(() => (active ? onStatusChanged(load) : undefined), [active, load]);
  return status;
}

// ---- Steps (the phone's step counter; needs the native part that is parked until the next APK) ----

export type Steps = {
  /** Today's steps, null while unknown. */
  count: number | null;
  /** Whether this build can count steps at all. */
  supported: boolean;
  /** Whether Android's "Physical activity" permission is still to be given. */
  needsPermission: boolean;
  requestAccess: () => void;
};

/** Steps today from the phone's step counter, -1 when it can't say. Only builds with the step counter's native part have it. */
const stepCounter = () => (LauncherKit as unknown as { getStepsToday?: () => number } | null)?.getStepsToday;

export function useSteps(active: boolean): Steps {
  const supported = typeof stepCounter() === 'function';
  const [count, setCount] = useState<number | null>(null);
  const [needsPermission, setNeedsPermission] = useState(false);
  const load = useCallback(async () => {
    try {
      const read = stepCounter();
      if (!read) return;
      if (Platform.OS === 'android' && Platform.Version >= 29) {
        const ok = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION);
        setNeedsPermission(!ok);
        if (!ok) return;
      }
      const n = read.call(LauncherKit);
      setCount(typeof n === 'number' && n >= 0 ? n : null);
    } catch (e) {
      noted('Widgets')(e);
    }
  }, []);
  usePoll(active && supported, 15000, load);
  const requestAccess = useCallback(() => {
    PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION)
      .then((answer) => {
        if (answer === PermissionsAndroid.RESULTS.GRANTED) return load();
        // Refused for good, Android no longer shows its question: say where to allow it, or a tap would do nothing.
        if (answer === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN && Platform.OS === 'android') {
          ToastAndroid.show('Allow Physical activity for this app in Settings', ToastAndroid.LONG);
        }
      })
      .catch(noted('Widgets'));
  }, [load]);
  return { count, supported, needsPermission, requestAccess };
}
