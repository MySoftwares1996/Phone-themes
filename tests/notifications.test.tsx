import { act, create } from 'react-test-renderer';

type N = { key: string; packageName: string; title: string; text: string; postTime: number };
const mockPhone = { access: true, version: 1, list: [] as N[], reads: 0, broken: false };

jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  Object.assign(shared.kit, {
    hasNotificationAccess: () => mockPhone.access,
    getNotificationsVersion: () => mockPhone.version,
    getNotifications: () => {
      if (mockPhone.broken) throw new Error('reconnecting');
      mockPhone.reads++;
      return mockPhone.list.slice();
    },
  });
  return { LauncherKit: shared.kit };
});

import { useNotifications } from '../src/hooks/useNotifications';

const note = (key: string): N => ({ key, packageName: 'x.a', title: key, text: '', postTime: 1 });

let shown: string[] = [];
function Probe({ active }: { active: boolean }) {
  shown = useNotifications(active).map((n) => n.key);
  return null;
}
const render = (active = true) => {
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<Probe active={active} />)));
  return tree;
};
const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  Object.assign(mockPhone, { access: true, version: 1, list: [note('a'), note('b')], reads: 0, broken: false });
});
afterEach(() => jest.useRealTimers());

test('what is on the phone is shown, and a new one follows', () => {
  const tree = render();
  expect(shown).toEqual(['a', 'b']);
  mockPhone.list = [note('c'), ...mockPhone.list];
  mockPhone.version++;
  wait(10100);
  expect(shown).toEqual(['c', 'a', 'b']);
  act(() => tree.unmount());
});

test('nothing is read again while nothing changed, nor after the widget is gone', () => {
  const tree = render();
  // Begun with the list read last, it looks at all of it once.
  wait(1);
  const reads = mockPhone.reads;
  wait(10000);
  expect(mockPhone.reads).toBe(reads);
  act(() => tree.unmount());
  mockPhone.version++;
  wait(10000);
  expect(mockPhone.reads).toBe(reads);
});

test('without notification access there is nothing; while Android reconnects the last ones stay', () => {
  const tree = render();
  mockPhone.broken = true;
  mockPhone.version++;
  wait(10100);
  expect(shown).toEqual(['a', 'b']);
  mockPhone.access = false;
  wait(10100);
  expect(shown).toEqual([]);
  act(() => tree.unmount());
});
