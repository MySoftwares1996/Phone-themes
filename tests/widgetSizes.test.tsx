import { StyleSheet } from 'react-native';
import { act, create, type ReactTestInstance } from 'react-test-renderer';
import { shared as mockFake } from './helpers';

// Every widget, in every state it can be in, at every size a home screen can give it. A negative letter size or
// ring is not drawn wrong by Android but ends the whole home screen (found on 30 Dec: the battery on a very low card).
const mockSays: Record<string, any> = {};

jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  return { LauncherKit: new Proxy(shared.kit, { get: (target: any, name: string) => (name in target ? target[name] : () => Promise.resolve(null)) }) };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/widgets/useWidgetData', () => {
  const real = jest.requireActual('../src/widgets/useWidgetData');
  const nil = () => {};
  return {
    ...real,
    useWeather: () => ({ state: mockSays.weather ?? { kind: 'loading' }, request: nil }),
    useNextEvent: () => ({ state: mockSays.calendar ?? { kind: 'loading' }, request: nil }),
    useNowPlaying: () => ({ access: true, playing: null, control: nil, requestAccess: nil, ...mockSays.music }),
    lastMusic: () => mockSays.last ?? null,
    useBattery: () => mockSays.battery ?? null,
    useFavourites: () => ({ people: mockSays.people ?? null, request: nil }),
    useRecentCalls: () => ({ calls: mockSays.calls ?? null, request: nil }),
    useSteps: () => ({ count: null, supported: true, needsPermission: false, requestAccess: nil, ...mockSays.steps }),
  };
});
jest.mock('../src/widgets/personalData', () => {
  const real = jest.requireActual('../src/widgets/personalData');
  return { ...real, useStored: (_key: string, fallback: unknown) => [mockSays.stored ?? fallback, () => {}] };
});

jest.mock('../src/money/money', () => ({
  useMoney: () => ({ state: 'reading', list: [], spent: 0, came: 0, today: 0, ...mockSays.money }),
  useMoneySettings: () => ({ first: 1, limit: 0, hide: false, ...mockSays.moneySet }),
}));

import { GAP, heightFactor, ICON_ROW, MIN_UNIT, stepsFor, WIDGET_INFO, type HeightStep, type PlacedWidget, type WidgetType } from '../src/widgets/widgetLayout';
import { WidgetView } from '../src/widgets/widgets';

const now = Date.now();
const HOUR = 3600_000;
const day = (n: number) => new Date(now + n * 24 * HOUR).toISOString().slice(0, 10);
const hours = [0, 1, 2, 3, 4].map((h) => ({ hour: (15 + h) % 24, temp: 31 - h, code: h, day: h < 3 }));
const call = (i: number, name: string | null, type: string) => ({ id: `${i}`, number: `555 010${i}`, name, type, date: now - i * 5 * HOUR });
const person = (i: number, name: string) => ({ id: `${i}`, name, starred: true, number: `555 011${i}` });
const songs = { packageName: 'com.songs' };

const CASES: [string, WidgetType, Record<string, any>][] = [
  ['clock', 'clock', {}],
  ['weather, loading', 'weather', { weather: { kind: 'loading' } }],
  ['weather, not allowed', 'weather', { weather: { kind: 'needs-permission' } }],
  ['weather, no place', 'weather', { weather: { kind: 'no-location' } }],
  ['weather, not loaded', 'weather', { weather: { kind: 'error' } }],
  ['weather', 'weather', { weather: { kind: 'ready', weather: { place: 'San Francisco International', temp: -12, high: -8, low: -21, code: 2, at: now - 5 * HOUR, day: true, hours } } }],
  ['calendar, not allowed', 'calendar', { calendar: { kind: 'needs-permission' } }],
  ['calendar, nothing', 'calendar', { calendar: { kind: 'ready', event: null } }],
  ['calendar, today', 'calendar', { calendar: { kind: 'ready', event: { title: 'Team meeting with the whole group', begin: now + HOUR, end: now + 2 * HOUR, allDay: false } } }],
  ['calendar, tomorrow', 'calendar', { calendar: { kind: 'ready', event: { title: 'Birthday', begin: now + 24 * HOUR, end: now + 48 * HOUR, allDay: true } } }],
  ['music, not allowed', 'music', { music: { access: false } }],
  ['music, nothing', 'music', {}],
  ['music, at rest', 'music', { last: { ...songs, title: 'Song 1 with a rather long name' } }],
  ['music, playing', 'music', { music: { playing: { ...songs, title: 'A song with a long name', artist: 'A band', playing: true, art: null } } }],
  ['battery', 'battery', { battery: { batteryLevel: 64, charging: false, buds: null, hoursLeft: 9 } }],
  ['battery and earbuds', 'battery', { battery: { batteryLevel: 100, charging: true, buds: 55, hoursLeft: null } }],
  ['suggested', 'suggested', {}],
  ['notes, empty', 'notes', { stored: '' }],
  ['notes', 'notes', { stored: 'Milk and curd\n[ ] Eggs\n[x] Bread\nCall the plumber\nPay the bill' }],
  ['weight, none', 'weight', { stored: [] }],
  ['weight', 'weight', { stored: [7, 5, 3, 1, 0].map((n) => ({ day: day(-n), kg: 78 - n * 0.3 })) }],
  ['app', 'app', {}],
  ['world clock', 'worldclock', {}],
  ['photos', 'photos', {}],
  ['favourites, not allowed', 'favourites', {}],
  ['favourites', 'favourites', { people: [person(1, 'Amma'), person(2, 'Ravi'), person(3, 'A friend with a long name')] }],
  ['calls, not allowed', 'calls', {}],
  ['calls', 'calls', { calls: [call(1, 'Amma', 'missed'), call(2, null, 'incoming'), call(3, 'Ravi', 'outgoing'), call(4, 'Office', 'declined')] }],
  ['countdown, none', 'countdown', { stored: { title: '', date: '', repeat: 'none' } }],
  ['countdown', 'countdown', { stored: { title: 'Holidays at home', date: day(125), repeat: 'year' } }],
  ['steps, not allowed', 'steps', { steps: { needsPermission: true } }],
  ['steps', 'steps', { steps: { count: 6234 } }],
  ['shortcuts', 'shortcuts', {}],
  ['money, not allowed', 'money', { money: { state: 'ask' } }],
  ['money', 'money', { money: { state: 'there', spent: 123456, came: 150000, today: 4320 } }],
  ['money with a limit', 'money', { money: { state: 'there', spent: 46200, came: 50000, today: 320 }, moneySet: { limit: 50000 } }],
  ['money, hidden', 'money', { money: { state: 'there', spent: 46200, came: 50000, today: 320 }, moneySet: { hide: true, limit: 20000 } }],
];

/** From the smallest a small widget gets (while widgets are moved) to the largest. */
const UNITS = [MIN_UNIT * 0.8, 70, 76, MIN_UNIT, 92, 100, 112, 125, 140, 155, 200, 240];
const apps = [{ packageName: 'com.songs', label: 'Songs' }, { packageName: 'com.example.app', label: 'Example' }] as any[];

/** What Android refuses: a letter size, line, ring or picture of nothing or less. */
function wrong(root: ReactTestInstance): string[] {
  const out: string[] = [];
  for (const n of root.findAll((x) => typeof x.type === 'string')) {
    const s: any = StyleSheet.flatten(n.props.style) ?? {};
    for (const key of ['fontSize', 'lineHeight']) if (key in s && s[key] !== undefined && !(s[key] > 0)) out.push(`${key} ${s[key]}`);
    for (const key of ['width', 'height', 'borderRadius', 'borderWidth', 'padding', 'gap']) if (typeof s[key] === 'number' && !(s[key] >= 0)) out.push(`${key} ${s[key]}`);
  }
  return out;
}

beforeEach(() => {
  mockFake.store.clear();
  jest.useFakeTimers();
  for (const k of Object.keys(mockSays)) delete mockSays[k];
});
afterEach(() => jest.useRealTimers());

test.each(CASES)('%s: nothing is smaller than nothing at any size', (_name, type, says) => {
  Object.assign(mockSays, says);
  const bad: string[] = [];
  for (const size of WIDGET_INFO[type].sizes) {
    for (const step of [undefined, ...stepsFor(type)] as (HeightStep | undefined)[]) {
      for (const unit of UNITS) {
        const factor = heightFactor(type, size, step);
        const width = size === 'small' ? unit : unit * 2 + GAP;
        const height = type === 'shortcuts' ? ICON_ROW : factor >= 2 ? unit * 2 + GAP : unit * factor;
        const widget = { id: 'w', type, size, step, app: 'com.example.app', apps: ['com.songs', 'com.example.app'] } as PlacedWidget;
        let tree!: ReturnType<typeof create>;
        act(() => void (tree = create(<WidgetView widget={widget} width={width} height={height} active apps={apps} />)));
        if (JSON.stringify(tree.toJSON()).includes('Widget unavailable')) bad.push(`${size} ${step} ${unit.toFixed(0)}: does not draw`);
        for (const w of wrong(tree.root)) bad.push(`${size} ${step ?? ''} ${unit.toFixed(0)}: ${w}`);
        act(() => tree.unmount());
      }
    }
  }
  expect(bad).toEqual([]);
});
