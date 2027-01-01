// The weather outside, over the home screen's wallpaper.
import { Animated } from 'react-native';
import { act, create } from 'react-test-renderer';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));
const mockState: { state: any } = { state: { kind: 'loading' } };
jest.mock('../src/widgets/useWidgetData', () => ({ useWeather: () => ({ ...mockState }) }));

import { SheetController } from '../src/hooks/useHomeSheets';
import { setKept } from '../src/settings/kept';
import { LiveWeather, skyOf, WeatherArt, type Sky } from '../src/wallpaper/LiveWeather';

const weather = (code: number, at = Date.now()) => ({ kind: 'ready', weather: { place: '', temp: 20, code, high: 1, low: 1, at, day: true, hours: [] } });
const art = (tree: ReturnType<typeof create>) => tree.root.findAll((n) => typeof n.type !== 'string' && !!n.props.sky).slice(0, 1).map((a) => [a.props.sky, a.props.moving]);

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('every code of the weather has its sky', () => {
  const of = (codes: number[], day = true) => codes.map((c) => skyOf(c, day));
  expect(of([0, 1, 2, 3, 45, 53, 61, 71, 80, 85, 95])).toEqual(['sun', 'sun', 'few', 'clouds', 'fog', 'drizzle', 'rain', 'snow', 'rain', 'snow', 'rain']);
  expect(of([0, 2], false)).toEqual(['stars', 'few']);
});

test('it moves for half a minute, only while the home screen is seen, and is gone when switched off or not known', () => {
  const sheet = new SheetController(800);
  let tree!: ReturnType<typeof create>;
  mockState.state = { kind: 'loading' };
  const draw = (seen: boolean) => <LiveWeather seen={seen} sheet={sheet} />;
  act(() => void (tree = create(draw(true))));
  expect(art(tree)).toEqual([]);
  mockState.state = weather(61);
  act(() => tree.update(draw(false)));
  expect(art(tree)).toEqual([['rain', false]]);
  act(() => tree.update(draw(true)));
  expect(art(tree)).toEqual([['rain', true]]);
  act(() => jest.advanceTimersByTime(31_000));
  expect(art(tree)).toEqual([['rain', false]]);
  // Another look at the home screen: it moves again, but not while the app drawer comes up.
  act(() => tree.update(draw(false)));
  act(() => tree.update(draw(true)));
  expect(art(tree)).toEqual([['rain', true]]);
  act(() => sheet.trackFromHome(-40));
  expect(art(tree)).toEqual([['rain', false]]);
  act(() => setKept('liveWeather', 'off'));
  expect(art(tree)).toEqual([]);
  act(() => setKept('liveWeather', 'on'));
  mockState.state = weather(61, Date.now() - 4 * 3600_000);
  act(() => tree.update(draw(false)));
  expect(art(tree)).toEqual([]);
  act(() => tree.unmount());
});

test.each(['sun', 'stars', 'few', 'clouds', 'fog', 'drizzle', 'rain', 'snow'] as Sky[])('%s is drawn with a few pictures only', (sky) => {
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<WeatherArt sky={sky} moving />)));
  const n = tree.root.findAllByType(Animated.Image).length;
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(7);
  act(() => jest.advanceTimersByTime(40_000));
  act(() => tree.unmount());
});
