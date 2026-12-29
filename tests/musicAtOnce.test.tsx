// The music card begins with the song that was read last, not with "Not playing" for a moment.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

type Song = { title: string; artist: string; packageName: string; playing: boolean; art: null };
const song = (title: string): Song => ({ title, artist: 'Box Band', packageName: 'com.example.music', playing: true, art: null });
let mockNow: Song | null = null;
jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const own: Record<string, unknown> = { hasNotificationAccess: () => true, getNowPlaying: () => mockNow };
  return { LauncherKit: new Proxy(own, { get: (_, name: string) => (name in own ? own[name] : shared.kit[name]) }) };
});

import { useNowPlaying } from '../src/widgets/useWidgetData';

/** Every title that was drawn, from the first picture on, of a page that opens and closes again. */
function opened(): string[] {
  const drawn: string[] = [];
  const Page = () => {
    drawn.push(useNowPlaying(true).playing?.title ?? 'Not playing');
    return null;
  };
  let tree: ReactTestRenderer | undefined;
  act(() => {
    tree = create(<Page />);
  });
  act(() => void jest.advanceTimersByTime(50));
  act(() => tree!.unmount());
  return drawn;
}

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

test('a page that opens begins with the last known song, and changes only when the music did', () => {
  mockNow = song('Song 1');
  expect(opened()).toEqual(['Not playing', 'Song 1']);
  expect(opened()).toEqual(['Song 1']);
  mockNow = song('Song 2');
  expect(opened()).toEqual(['Song 1', 'Song 2']);
  mockNow = null;
  expect(opened()).toEqual(['Song 2', 'Not playing']);
  expect(opened()).toEqual(['Not playing']);
});
