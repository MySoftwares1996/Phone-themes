import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';

import { LauncherKit, type CalendarEvent, type ControlStatus, type NowPlaying } from '../../modules/launcher-kit';

/** Re-run `load` every `ms` while `active`, and when the launcher comes back to the front. */
function usePoll(active: boolean, ms: number, load: () => void) {
  useEffect(() => {
    if (!active) return;
    const first = setTimeout(load, 0);
    // Nothing is on screen while the launcher is in the background: skip those ticks.
    const id = setInterval(() => AppState.currentState === 'active' && load(), ms);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && load());
    return () => {
      clearTimeout(first);
      clearInterval(id);
      sub.remove();
    };
  }, [active, ms, load]);
}

async function ensure(kind: 'location' | 'calendar', ask: boolean) {
  if (Platform.OS !== 'android' || !LauncherKit) return false;
  const permission =
    kind === 'location'
      ? PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION
      : PermissionsAndroid.PERMISSIONS.READ_CALENDAR;
  if (await PermissionsAndroid.check(permission)) return true;
  if (!ask) return false;
  return (await PermissionsAndroid.request(permission)) === PermissionsAndroid.RESULTS.GRANTED;
}

// ---- Weather (Open-Meteo, no account needed) ----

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

export type Weather = { place: string | null; temp: number; high: number; low: number; code: number; at: number };
export type WeatherState =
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
export function cachedWeather(): Weather | null {
  try {
    const raw = LauncherKit?.getSetting(weatherKey());
    return raw ? (JSON.parse(raw) as Weather) : null;
  } catch {
    return null;
  }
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
    const loc = await LauncherKit.getLocationAsync().catch(() => null);
    if (!loc) {
      setState(cached ? { kind: 'ready', weather: cached } : { kind: 'no-location' });
      return;
    }
    try {
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude.toFixed(3)}&longitude=${loc.longitude.toFixed(3)}` +
        '&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto' +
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
      };
      LauncherKit.setSetting(weatherKey(), JSON.stringify(weather));
      setState({ kind: 'ready', weather });
    } catch {
      setState(cached ? { kind: 'ready', weather: cached } : { kind: 'error' });
    }
  }, []);

  const busy = useRef(false);
  const load = useCallback(async (ask = false) => {
    if (!LauncherKit || busy.current) return;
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

/** WMO weather code → icon and words. */
export function describeWeather(code: number): { icon: string; label: string } {
  if (code === 0) return { icon: 'sunny', label: 'Clear' };
  if (code <= 2) return { icon: 'partly-sunny', label: 'Partly cloudy' };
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

export type CalendarState =
  | { kind: 'unavailable' | 'needs-permission' | 'loading' }
  | { kind: 'ready'; event: CalendarEvent | null };

export function useNextEvent(active: boolean) {
  const [state, setState] = useState<CalendarState>(() => ({ kind: LauncherKit ? 'loading' : 'unavailable' }));

  const load = useCallback(async (ask = false) => {
    if (!LauncherKit) return;
    if (!(await ensure('calendar', ask))) {
      setState({ kind: 'needs-permission' });
      return;
    }
    try {
      setState({ kind: 'ready', event: await LauncherKit.getNextEventAsync() });
    } catch {
      setState({ kind: 'ready', event: null });
    }
  }, []);

  const poll = useCallback(() => void load(false), [load]);
  usePoll(active, 5 * 60 * 1000, poll);

  return { state, request: () => void load(true) };
}

// ---- Now playing ----

export function useNowPlaying(active: boolean) {
  const [state, setState] = useState<{ access: boolean | null; playing: NowPlaying | null }>({
    access: null,
    playing: null,
  });

  const load = useCallback(() => {
    if (!LauncherKit) return;
    try {
      const access = LauncherKit.hasNotificationAccess();
      setState({ access, playing: access ? LauncherKit.getNowPlaying() : null });
    } catch {
      // The notification listener is reconnecting: keep what is shown.
    }
  }, []);
  usePoll(active, 2000, load);

  const control = (action: 'play' | 'pause' | 'next' | 'previous') => {
    LauncherKit?.mediaControl(action);
    setTimeout(load, 300);
  };

  return { ...state, control, requestAccess: () => LauncherKit?.requestNotificationAccess() };
}

// ---- Battery ----

export function useBattery(active: boolean) {
  const [status, setStatus] = useState<Pick<ControlStatus, 'batteryLevel' | 'charging'> | null>(null);
  const load = useCallback(() => {
    try {
      const s = LauncherKit?.getControlStatus();
      if (s) setStatus({ batteryLevel: s.batteryLevel, charging: s.charging });
    } catch {
      // ignore
    }
  }, []);
  usePoll(active, 30000, load);
  return status;
}
