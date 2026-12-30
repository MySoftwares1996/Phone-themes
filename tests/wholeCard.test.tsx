// A notification's card is touched up to its edges: a tap or a hold beside the words does the same as one on them.
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

const mockOpened: string[] = [];
jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const own: Record<string, unknown> = { hasNotificationAccess: () => true, getAppIconAsync: async () => '', openNotification: (key: string) => mockOpened.push(key) > 0 };
  return { LauncherKit: new Proxy(own, { get: (_, name: string) => (name in own ? own[name] : shared.kit[name]) }) };
});

import { Now } from '../src/controlcenter/Now';
import { space } from '../src/design/tokens';

const flat = (one: ReactTestInstance) => StyleSheet.flatten(one.props.style as StyleProp<ViewStyle>) ?? {};
const note = { key: 'k1', packageName: 'com.example.app', appName: 'App', title: 'Letter', text: 'words', postTime: 0, clearable: true };

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

test('the room round the words belongs to what is touched, not to the card', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => void (tree = create(<Now items={[note] as never} onOpened={() => {}} />)));
  const area = tree.root.findAll((n) => n.props.accessibilityHint === 'Touch and hold for more' && typeof n.props.onPress === 'function')[0];
  expect(flat(area)).toMatchObject({ flex: 1, paddingVertical: space.lg - 1, paddingLeft: space.lg - 1 });
  // Up to the card itself, which is the one with the round corners, nothing in between keeps a finger away.
  let up = area.parent;
  while (up && flat(up).borderRadius !== 34) {
    for (const side of ['padding', 'paddingTop', 'paddingLeft', 'paddingVertical', 'paddingHorizontal', 'margin'] as const) expect(flat(up)[side] ?? 0).toBe(0);
    up = up.parent;
  }
  expect(up).toBeTruthy();
  expect(flat(up!).padding ?? 0).toBe(0);
  act(() => area.props.onPress());
  expect(mockOpened).toEqual(['k1']);
  act(() => tree.unmount());
});
