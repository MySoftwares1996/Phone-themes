// The home screen's calendar widget: which events count as today's.
import { act, create, type ReactTestRendererJSON } from 'react-test-renderer';

let mockEvent: unknown = null;
jest.mock('../modules/launcher-kit', () => {
  const base: Record<string, unknown> = {
    addListener: () => ({ remove: () => {} }),
    getNextEventAsync: async () => mockEvent,
    getSetting: () => null,
  };
  return { LauncherKit: new Proxy(base, { get: (t, n: string) => (n in t ? t[n] : () => null) }) };
});

import { CalendarWidget } from '../src/widgets/parts/calendar';

const DAY = 86_400_000;
type Node = ReactTestRendererJSON | string | null | Node[];
const texts = (node: Node): string[] =>
  typeof node === 'string' ? [node] : !node ? [] : Array.isArray(node) ? node.flatMap(texts) : texts((node.children ?? []) as Node[]);

/** What the widget says on the morning of 24 December with this as the next event. */
async function wordsFor(event: unknown) {
  mockEvent = event;
  jest.useFakeTimers({ now: new Date(2026, 11, 24, 10, 0) });
  let r!: ReturnType<typeof create>;
  await act(async () => {
    r = create(
      <CalendarWidget widget={{ id: 'w', type: 'calendar', size: 'small' }} width={170} height={145} active editing={false} apps={[]} onLongPress={() => {}} />,
    );
  });
  await act(async () => void jest.advanceTimersByTime(50));
  const words = texts(r.toJSON() as Node).join('|');
  act(() => r.unmount());
  jest.useRealTimers();
  return words;
}

beforeAll(() => {
  const { PermissionsAndroid, Platform } = require('react-native');
  Object.defineProperty(Platform, 'OS', { get: () => 'android' });
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
});

test('an event of several days that began yesterday is still today', async () => {
  const begin = Date.UTC(2026, 11, 23);
  const words = await wordsFor({ title: 'Family trip', begin, end: begin + 3 * DAY, allDay: true });
  expect(words).toContain('Family trip|All day');
  expect(words).not.toContain('No more events');
});

test('a later day is named, and is not shown as today', async () => {
  const begin = Date.UTC(2026, 11, 26);
  const words = await wordsFor({ title: 'Wedding', begin, end: begin + DAY, allDay: true });
  expect(words).toContain('No more events|Sat| · |Wedding');
});
