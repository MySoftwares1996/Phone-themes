import { act, create } from 'react-test-renderer';
import { createElement } from 'react';

const mockUpdates = {
  isEnabled: true,
  channel: 'production',
  runtimeVersion: 'x',
  useUpdates: () => ({ currentlyRunning: { isEmbeddedLaunch: true }, isUpdatePending: false }),
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
};
jest.mock('expo-updates', () => mockUpdates);

test('a check that gets no answer fails after a while, and can be tried again', async () => {
  const dev = (global as { __DEV__?: boolean }).__DEV__;
  (global as { __DEV__?: boolean }).__DEV__ = false;
  jest.useFakeTimers();
  try {
    const { useOtaUpdates, CHECK_LIMIT_MS } = require('../src/hooks/useOtaUpdates') as typeof import('../src/hooks/useOtaUpdates');
    mockUpdates.checkForUpdateAsync.mockReturnValue(new Promise(() => {}));
    let updates!: ReturnType<typeof useOtaUpdates>;
    function Probe() {
      updates = useOtaUpdates();
      return null;
    }
    let tree!: ReturnType<typeof create>;
    act(() => void (tree = create(createElement(Probe))));
    act(() => void updates.checkNow());
    expect(updates.busy).toBe(true);
    await act(async () => void (await jest.advanceTimersByTimeAsync(CHECK_LIMIT_MS + 100)));
    expect(updates.busy).toBe(false);
    expect(updates.manual).toBe('error');
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: false });
    await act(async () => void (await updates.checkNow()));
    expect(updates.manual).toBe('up-to-date');
    act(() => tree.unmount());
  } finally {
    jest.useRealTimers();
    (global as { __DEV__?: boolean }).__DEV__ = dev;
  }
});
