const mockLog: string[] = [];
let mockBroken = false;
jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  Object.assign(shared.kit, {
    expandSystemShade: (quick: boolean) => {
      if (mockBroken) throw new Error('no such panel');
      mockLog.push(quick ? 'quick settings' : 'notifications');
      return true;
    },
  });
  return { LauncherKit: shared.kit };
});

import { quietErrorLines } from '../src/support/errorLog';
import { openAndroidPanel } from '../src/systemPanels';

test('the home screen’s swipe down opens Android’s own panels', () => {
  openAndroidPanel(false);
  openAndroidPanel(true);
  expect(mockLog).toEqual(['notifications', 'quick settings']);
});

test('a phone that refuses it goes on quietly, with a note for the problem report', () => {
  mockBroken = true;
  expect(() => openAndroidPanel(false)).not.toThrow();
  expect(quietErrorLines().join('\n')).toMatch(/openAndroidPanel - no such panel/);
});
