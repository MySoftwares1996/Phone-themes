import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import { shared as fake } from './helpers';

jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  shared.kit.lockScreen = () => {
    shared.calls.push('lockScreen');
    return true;
  };
  const kit = new Proxy(shared.kit, {
    get: (target: any, name: string) => (name in target ? target[name] : () => Promise.resolve(null)),
  });
  return { LauncherKit: kit };
});

import { LauncherSettingsProvider } from '../src/settings/LauncherSettings';
import { useDoubleTapLock } from '../src/doubleTapLock';

let tap: ReturnType<typeof useDoubleTapLock>;
function Probe() {
  tap = useDoubleTapLock();
  return <Text>probe</Text>;
}
const press = (x = 100, y = 300) => tap!({ nativeEvent: { pageX: x, pageY: y } } as any);
const mount = (saved?: object) => {
  fake.store.clear();
  fake.calls.length = 0;
  if (saved) fake.store.set('launcherSettings', JSON.stringify(saved));
  act(() => {
    create(
      <LauncherSettingsProvider>
        <Probe />
      </LauncherSettingsProvider>,
    );
  });
};

describe('double-tap to lock on the home screen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(1_000_000);
  });
  afterEach(() => jest.useRealTimers());

  it('locks on the second of two quick taps in the same place', () => {
    mount();
    press();
    jest.setSystemTime(1_000_200);
    press(110, 305);
    expect(fake.calls.filter((c) => c === 'lockScreen')).toHaveLength(1);
  });

  it('does nothing for one tap, slow taps or taps far apart', () => {
    mount();
    press();
    expect(fake.calls).not.toContain('lockScreen');
    jest.setSystemTime(1_000_600);
    press();
    jest.setSystemTime(1_000_700);
    press(300, 40);
    expect(fake.calls).not.toContain('lockScreen');
  });

  it('needs two new taps for the next lock', () => {
    mount();
    press();
    jest.setSystemTime(1_000_100);
    press();
    jest.setSystemTime(1_000_200);
    press();
    expect(fake.calls.filter((c) => c === 'lockScreen')).toHaveLength(1);
  });

  it('is off when the switch is off', () => {
    mount({ doubleTapHome: false });
    expect(tap).toBeUndefined();
  });
});
