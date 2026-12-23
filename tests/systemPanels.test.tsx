import { act, create } from 'react-test-renderer';

const mockLog: string[] = [];
const mockState = { edge: true, phoneBarOff: true, broken: false };
jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  Object.assign(shared.kit, {
    expandSystemShade: (quick: boolean) => void mockLog.push(quick ? 'open:quick' : 'open:notifications'),
    finishControlCenter: () => void mockLog.push('leave'),
    setStatusStrip: (on: boolean) => {
      if (mockState.broken) throw new Error('old build');
      mockLog.push(`strip:${on}`);
    },
    setDoubleTapStatus: (on: boolean) => void mockLog.push(`statusTap:${on}`),
    isEdgeTriggerEnabled: () => mockState.edge,
    setEdgeTriggerEnabled: (on: boolean) => void mockLog.push(`edge:${on}`),
    isPhoneBarOff: () => mockState.phoneBarOff,
    setPhoneBarOff: (off: boolean) => (mockLog.push(`phoneBarOff:${off}`), true),
  });
  return { LauncherKit: shared.kit };
});

import { PanelHandover } from '../src/PanelHandover';
import { retireNativePanels } from '../src/systemPanels';

beforeEach(() => {
  jest.useFakeTimers();
  mockLog.length = 0;
  Object.assign(mockState, { edge: true, phoneBarOff: true, broken: false });
});
afterEach(() => jest.useRealTimers());

const show = (panel: 'controls' | 'notifications') => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<PanelHandover panel={panel} />);
  });
  return tree;
};

test('a swipe the installed app still catches opens Android\u2019s own panel once, and the empty screen leaves', () => {
  const tree = show('notifications');
  expect(tree.toJSON()).toBeNull();
  expect(mockLog).toEqual(['open:notifications', 'leave']);
  // Not in front yet at that moment: it keeps asking to leave, but never opens the panel again.
  act(() => jest.advanceTimersByTime(3000));
  expect(mockLog.filter((l) => l === 'leave').length).toBeGreaterThan(3);
  expect(mockLog.filter((l) => l.startsWith('open'))).toHaveLength(1);
  act(() => tree.unmount());
});

test('the right half goes to quick settings', () => {
  const tree = show('controls');
  expect(mockLog[0]).toBe('open:quick');
  act(() => tree.unmount());
});

test('every native part of the old panels is switched off, and Android\u2019s own bar comes back', () => {
  retireNativePanels();
  expect(mockLog).toEqual(['strip:false', 'statusTap:false', 'edge:false', 'phoneBarOff:false']);
});

test('one part that fails does not keep the others on, and nothing already off is touched', () => {
  Object.assign(mockState, { broken: true, phoneBarOff: false });
  retireNativePanels();
  expect(mockLog).toEqual(['statusTap:false', 'edge:false']);
});
