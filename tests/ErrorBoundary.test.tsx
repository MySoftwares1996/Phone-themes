import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));

import { quietErrorLines } from '../src/support/errorLog';
import { ErrorBoundary, closeDialer, closePanel, guarded, handOverLock, homeFallback, widgetFallback } from '../src/support/ErrorBoundary';

let broken = true;
function Bomb() {
  if (broken) throw new Error('draw failed');
  return <Text>fine</Text>;
}
const texts = (tree: ReturnType<typeof create>) => JSON.stringify(tree.toJSON());

beforeEach(() => {
  broken = true;
  mockFake.store.clear();
  mockFake.calls.length = 0;
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

test('a failing screen shows the fallback and records the failure', () => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <ErrorBoundary where="Home" fallback={homeFallback}>
        <Bomb />
      </ErrorBoundary>,
    );
  });
  expect(texts(tree)).toContain('Something went wrong');
  expect(texts(tree)).toContain('Your apps and settings are safe.');
  expect(quietErrorLines().join('\n')).toMatch(/Home - draw failed/);
});

test('Try again draws the screen once it works', () => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <ErrorBoundary where="Home" fallback={homeFallback}>
        <Bomb />
      </ErrorBoundary>,
    );
  });
  broken = false;
  const button = tree.root.findByProps({ accessibilityLabel: 'Try again' });
  act(() => button.props.onPress());
  expect(texts(tree)).toContain('fine');
  expect(texts(tree)).not.toContain('Something went wrong');
});

test('a widget that fails leaves its neighbours alone, and recovers when its settings change', () => {
  let tree!: ReturnType<typeof create>;
  const view = (key: string) => (
    <>
      <ErrorBoundary where="Widget a" fallback={widgetFallback} resetKey={key}>
        <Bomb />
      </ErrorBoundary>
      <ErrorBoundary where="Widget b" fallback={widgetFallback}>
        <Text>neighbour</Text>
      </ErrorBoundary>
    </>
  );
  act(() => {
    tree = create(view('one'));
  });
  expect(texts(tree)).toContain('Widget unavailable');
  expect(texts(tree)).toContain('neighbour');
  broken = false;
  act(() => tree.update(view('two')));
  expect(texts(tree)).toContain('fine');
  expect(texts(tree)).not.toContain('Widget unavailable');
});

test('guarded() wraps a screen the same way', () => {
  const Screen = guarded(Bomb, 'Panel', widgetFallback);
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<Screen />);
  });
  expect(texts(tree)).toContain('Widget unavailable');
  expect(Screen.displayName).toBe('Guarded(Panel)');
});

test('a failed panel, dialer or lock screen hands over to Android instead of staying blank', () => {
  for (const [fallback, call] of [
    [closePanel, 'finishControlCenter'],
    [closeDialer, 'finishDialer'],
    [handOverLock, 'unlockLockScreen'],
  ] as const) {
    mockFake.calls.length = 0;
    act(() => {
      create(
        <ErrorBoundary where="x" fallback={fallback}>
          <Bomb />
        </ErrorBoundary>,
      );
    });
    expect(mockFake.calls).toEqual([call]);
  }
});
