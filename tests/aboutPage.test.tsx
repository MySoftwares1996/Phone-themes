import { act, create } from 'react-test-renderer';
import { createElement } from 'react';

import { About } from '../src/components/help/AboutPage';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaInsetsContext: require('react').createContext(null),
  SafeAreaProvider: ({ children }: { children: unknown }) => children,
}));

type Updates = Parameters<typeof About>[0]['updates'];
const base: Updates = {
  supported: true,
  channel: 'production',
  runtimeVersion: '1972af63e819',
  runningUpdateDate: null,
  isUpdatePending: false,
  readyDate: null,
  busy: false,
  manual: 'idle',
  progress: undefined,
  lastChecked: null,
  checkNow: jest.fn(async () => {}),
  apply: jest.fn(),
};

const draw = (more: Partial<Updates>) => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(createElement(About, { updates: { ...base, ...more } }));
  });
  return tree;
};
const said = (tree: ReturnType<typeof create>) => JSON.stringify(tree.toJSON());
const button = (tree: ReturnType<typeof create>, label: string) => tree.root.findAll((n) => !!n.props.onPress && n.props.accessibilityLabel === label)[0];


test.each([
  [{}, 'Press below to look for a new version.', 'Check for updates'],
  [{ manual: 'up-to-date' as const }, 'You have the latest version.', 'Up to date'],
  [{ manual: 'error' as const }, 'Could not check. Are you online?', 'Try again'],
])('%j: the button asks for a check', (more, words, label) => {
  const tree = draw(more);
  expect(said(tree)).toContain(words);
  act(() => {
    button(tree, label).props.onPress();
  });
  expect(base.checkNow).toHaveBeenCalled();
  act(() => tree.unmount());
});

test('a download shows how far it is and takes no press; a waiting update restarts', () => {
  const loading = draw({ busy: true, manual: 'downloading', progress: 0.64 });
  expect(said(loading)).toContain('Downloading 64%');
  expect(loading.root.findAll((n) => n.props.accessibilityLabel === 'Downloading 64%' && n.props.disabled === true).length).toBeGreaterThan(0);
  act(() => loading.unmount());
  const ready = draw({ isUpdatePending: true });
  act(() => button(ready, 'Restart now').props.onPress());
  expect(base.apply).toHaveBeenCalled();
  act(() => ready.unmount());
});

test('a build without updates has the report row and no button', () => {
  const tree = draw({ supported: false });
  expect(said(tree)).toContain('Updates work in release builds of the app.');
  expect(said(tree)).toContain('Report a problem');
  expect(button(tree, 'Check for updates')).toBeUndefined();
  act(() => tree.unmount());
});
