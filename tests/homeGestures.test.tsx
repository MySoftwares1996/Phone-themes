// The home screen's swipe up: the App Library follows the finger, and a finger that rests opens recent apps instead.
import { createElement } from 'react';
import { PanResponder, type GestureResponderEvent, type PanResponderCallbacks, type PanResponderGestureState } from 'react-native';
import { act, create } from 'react-test-renderer';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));
const mockShow = jest.fn();
const mockRead = jest.fn();
jest.mock('../src/recents', () => ({ showRecents: () => mockShow(), readAhead: () => mockRead() }));
jest.mock('../src/haptics', () => ({ hapticLong: () => {} }));

import { Popup, popupOpen } from '../src/design/Popup';
import { useHomeSheets } from '../src/hooks/useHomeSheets';

let sheets!: ReturnType<typeof useHomeSheets>;
let pan!: PanResponderCallbacks;
let shown: ReturnType<typeof create>;

beforeEach(() => {
  jest.useFakeTimers();
  mockShow.mockClear();
  mockRead.mockClear();
  const made = jest.spyOn(PanResponder, 'create');
  const Probe = () => {
    sheets = useHomeSheets();
    return null;
  };
  act(() => void (shown = create(<Probe />)));
  // The first belongs to the sheet, the second to the home screen.
  pan = made.mock.calls[1][0];
  made.mockRestore();
});
afterEach(() => {
  act(() => shown.unmount());
  jest.useRealTimers();
});

const e = {} as GestureResponderEvent;
const g = (dy: number, more = {}) => ({ dx: 0, dy, vx: 0, vy: 0, moveX: 100, ...more }) as PanResponderGestureState;
const takes = (dy: number) => pan.onMoveShouldSetPanResponderCapture!(e, g(dy));
const move = (dy: number) => act(() => void pan.onPanResponderMove!(e, g(dy)));

test('held still, it opens recent apps once, and Android is asked for them before that', () => {
  expect(takes(-20)).toBe(true);
  for (const dy of [-20, -50, -90]) move(dy);
  act(() => jest.advanceTimersByTime(160));
  expect(mockRead).toHaveBeenCalledTimes(1);
  expect(mockShow).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(260));
  expect(mockShow).toHaveBeenCalledTimes(1);
  // The finger goes on and lifts: the App Library stays away.
  move(-300);
  act(() => void pan.onPanResponderRelease!(e, g(-300, { vy: -2 })));
  act(() => jest.advanceTimersByTime(2000));
  expect(mockShow).toHaveBeenCalledTimes(1);
  expect(sheets.drawer.open).toBe(false);
});

test('a swipe that goes on opens the App Library, and nothing is asked', () => {
  takes(-20);
  for (let dy = -20; dy > -400; dy -= 20) {
    move(dy);
    act(() => jest.advanceTimersByTime(16));
  }
  act(() => void pan.onPanResponderRelease!(e, g(-400, { vy: -1 })));
  act(() => jest.advanceTimersByTime(2000));
  expect(sheets.drawer.open).toBe(true);
  expect([mockRead.mock.calls.length, mockShow.mock.calls.length]).toEqual([0, 0]);
});

test('a drag on a pop-up does not move the home screen behind it', () => {
  let popup!: ReturnType<typeof create>;
  act(() => void (popup = create(createElement(Popup, { visible: false }))));
  expect([popupOpen(), takes(-40)]).toEqual([false, true]);
  act(() => popup.update(createElement(Popup, { visible: true })));
  expect([popupOpen(), takes(-40), takes(40)]).toEqual([true, false, false]);
  act(() => popup.unmount());
  expect([popupOpen(), takes(-40)]).toEqual([false, true]);
});
