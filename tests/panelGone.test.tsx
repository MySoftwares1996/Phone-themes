// A centre pulled down in the very moment the one before it goes away: that one may close only itself (PanelRoot).
import { act, create } from 'react-test-renderer';
import { BackHandler } from 'react-native';

import { PanelRoot } from '../src/controlcenter/PanelRoot';

const mockGone: number[] = [];
const mockKit: { panelGone?: (page: number) => void } = {};
let mockClose = () => {};
jest.mock('../modules/launcher-kit', () => ({
  get LauncherKit() {
    return mockKit;
  },
}));
jest.mock('../src/settings/stored', () => ({ storedOptions: () => ({ notificationCenter: true, controlCenter: true }) }));
jest.mock('../src/systemPanels', () => ({ openAndroidPanel: () => {} }));
jest.mock('../src/design/SafeArea', () => ({ SafeArea: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../src/components/ConfirmDialog', () => ({ ConfirmDialog: () => null }));
jest.mock('../src/controlcenter/Panel', () => ({
  Panel: ({ onClose }: { onClose: () => void }) => {
    mockClose = onClose;
    return null;
  },
}));

const exit = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => {});
beforeEach(() => {
  mockGone.length = 0;
  exit.mockClear();
  mockKit.panelGone = (page) => void mockGone.push(page);
});

test('it is closed by its own number', () => {
  act(() => void create(<PanelRoot panel="controls" page={7} />));
  mockClose();
  expect(mockGone).toEqual([7]);
  expect(exit).not.toHaveBeenCalled();
});

test('an older app without numbers closes the one in front, as before', () => {
  act(() => void create(<PanelRoot panel="controls" />));
  mockClose();
  expect(mockGone).toEqual([]);
  expect(exit).toHaveBeenCalledTimes(1);
});

test('nor does it fail with a number the app does not take', () => {
  delete mockKit.panelGone;
  act(() => void create(<PanelRoot panel="notifications" page={3} />));
  mockClose();
  expect(exit).toHaveBeenCalledTimes(1);
});
