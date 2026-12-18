import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import { shared as fake } from './helpers';

type N = { key: string; clearable: boolean; packageName: string };
const state: { list: N[]; version: number; dismissed: string[]; all: number } = { list: [], version: 1, dismissed: [], all: 0 };

jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const kit = new Proxy(shared.kit, {
    get: (target: any, name: string) => {
      if (name === 'hasNotificationAccess') return () => true;
      if (name === 'getNotificationsVersion') return () => (globalThis as any).__notes.version;
      if (name === 'getNotifications') return () => (globalThis as any).__notes.list.slice();
      if (name === 'dismissNotification') return (k: string) => ((globalThis as any).__notes.dismissed.push(k), true);
      if (name === 'dismissAllNotifications') return () => void (globalThis as any).__notes.all++;
      return name in target ? target[name] : () => null;
    },
  });
  return { LauncherKit: kit };
});

import { useNotifications } from '../src/hooks/useNotifications';

let api!: ReturnType<typeof useNotifications>;
function Probe() {
  api = useNotifications(true);
  return <Text>{api.items.map((n) => n.key).join(',')}</Text>;
}

const render = () => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<Probe />);
  });
  return tree;
};

let run = 0;
beforeEach(() => {
  fake.store.clear();
  jest.useFakeTimers();
  (globalThis as any).__notes = state;
  // The hook remembers what was cleared in module memory, so every test uses its own keys.
  run += 1;
  state.list = [
    { key: `a${run}`, clearable: true, packageName: 'x.a' },
    { key: `b${run}`, clearable: false, packageName: 'x.b' },
  ];
  state.version = 1;
  state.dismissed = [];
  state.all = 0;
});
afterEach(() => jest.useRealTimers());

describe('Clear all', () => {
  it('asks Android to clear what it can and hides what it will not clear', () => {
    const tree = render();
    expect(api.items.map((n) => n.key)).toEqual([`a${run}`, `b${run}`]);
    act(() => api.dismissAll());
    expect(api.items).toEqual([]);
    expect(state.all).toBe(1);
    expect(state.dismissed).toContain(`a${run}`);
    // Android keeps "b" (ongoing) and still lists it: the panel does not show it again
    act(() => {
      jest.advanceTimersByTime(1500);
    });
    expect(api.items.map((n) => n.key)).toEqual([]);
    act(() => tree.unmount());
  });

  it('hides a single ongoing card that is swiped away', () => {
    const tree = render();
    act(() => api.dismiss(`b${run}`));
    expect(api.items.map((n) => n.key)).toEqual([`a${run}`]);
    state.version++;
    act(() => {
      jest.advanceTimersByTime(1500);
    });
    expect(api.items.map((n) => n.key)).toEqual([`a${run}`]);
    act(() => tree.unmount());
  });
});
