import { createElement } from 'react';
import { Animated } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { PhoneState } from '../src/controlcenter/native';
import { levelAt, partOf, shownVolumes, stretch, VolumeStage } from '../src/controlcenter/VolumeStage';

jest.mock('../modules/launcher-kit', () => ({
  get LauncherKit() {
    return require('./helpers').shared.kit;
  },
}));

type Volume = PhoneState['volumes'][number];
const media: Volume = { name: 'media', level: 8, min: 0, max: 16 };
const ring: Volume = { name: 'ring', level: 7, min: 0, max: 7 };
const notification: Volume = { name: 'notification', level: 0, min: 0, max: 7 };
const alarm: Volume = { name: 'alarm', level: 4, min: 1, max: 7 };
const call: Volume = { name: 'call', level: 3, min: 1, max: 5 };

test('calls take the place of the alarm where the app can tell them', () => {
  expect(shownVolumes([alarm, media, ring, notification]).map((v) => v.name)).toEqual(['media', 'ring', 'notification', 'alarm']);
  expect(shownVolumes([alarm, media, ring, notification, call]).map((v) => v.name)).toEqual(['media', 'ring', 'notification', 'call']);
  expect(shownVolumes([media]).map((v) => v.name)).toEqual(['media']);
});

test('every level a finger can set is one the phone has, and leads back to the same place', () => {
  for (const v of [media, ring, notification, alarm, call]) {
    for (let level = v.min; level <= v.max; level++) expect(levelAt(v, partOf({ ...v, level }))).toBe(level);
    for (let p = 0; p <= 1; p += 0.01) {
      const level = levelAt(v, p);
      expect(level).toBeGreaterThanOrEqual(v.min);
      expect(level).toBeLessThanOrEqual(v.max);
    }
  }
  expect(partOf({ ...media, min: 3, max: 3 })).toBe(0);
});

test('pulled past an end, the glass gives ever less and never tears', () => {
  expect(stretch(0)).toBeCloseTo(0);
  expect(stretch(0.2)).toBeGreaterThan(stretch(0.1));
  expect(stretch(50)).toBeLessThan(0.1);
  expect(stretch(-0.3)).toBeCloseTo(-stretch(0.3));
});

describe('on the screen', () => {
  let tree: ReactTestRenderer;
  const [onChange, onEnd, onRinger, onSettings, onClose] = [jest.fn(), jest.fn(), jest.fn(), jest.fn(), jest.fn()];
  const element = (volumes: Volume[], device: string | null = null, ringer = 0) => createElement(VolumeStage, { volumes, device, ringer, away: new Animated.Value(0), onChange, onEnd, onRinger, onSettings, onClose });
  const words = () => tree.root.findAll((n) => (n.type as unknown) === 'Text').map((n) => n.children.join(''));
  const bar = (name: string) => tree.root.findAll((n) => n.props?.accessibilityLabel === `${name} level` && !!n.props.onAccessibilityAction)[0];
  const press = (name: string, actionName: string) => act(async () => bar(name).props.onAccessibilityAction({ nativeEvent: { actionName } }));
  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    await act(async () => void (tree = create(element([media, ring, notification, alarm]))));
  });
  afterEach(() => {
    act(() => tree.unmount());
    jest.useRealTimers();
  });

  test('a bar tells its own volume, as far as it was moved', async () => {
    await press('Media', 'increment');
    expect(onChange).toHaveBeenLastCalledWith(media, 0.6);
    await press('Ring', 'decrement');
    expect(onChange).toHaveBeenLastCalledWith(ring, 0.9);
    expect(onEnd).toHaveBeenCalledTimes(2);
    // Already at its end: it goes no further.
    await press('Notification', 'decrement');
    expect(onChange).toHaveBeenLastCalledWith(notification, 0);
  });

  test('a tap on the sign switches it off and brings it back as loud as it was', async () => {
    await press('Media', 'activate');
    expect(onChange).toHaveBeenLastCalledWith(media, 0);
    await press('Media', 'activate');
    expect(onChange).toHaveBeenLastCalledWith(media, 0.5);
    // One that was off from the start gets some sound.
    await press('Notification', 'activate');
    expect(onChange.mock.lastCall![1]).toBeGreaterThan(0);
  });

  test('a finger to the right makes it louder, one up or down does nothing', async () => {
    const at = (x: number, y: number, t: number) => ({
      nativeEvent: {},
      touchHistory: {
        numberActiveTouches: 1, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: t,
        touchBank: [{ touchActive: true, startPageX: 150, startPageY: 300, startTimeStamp: 1, currentPageX: x, currentPageY: y, currentTimeStamp: t, previousPageX: 150, previousPageY: 300, previousTimeStamp: t - 1 }],
      },
    });
    const drag = async (x: number, y: number) => {
      const on = bar('Media').props;
      await act(async () => {
        on.onResponderGrant(at(150, 300, 1));
        on.onResponderMove(at(x, y, 9));
        on.onResponderRelease(at(x, y, 12));
      });
    };
    await drag(152, 200);
    expect(onChange).not.toHaveBeenCalled();
    await drag(190, 300);
    expect(onChange.mock.lastCall![1]).toBeGreaterThan(0.6);
    expect(onChange.mock.lastCall![1]).toBeLessThan(0.8);
    // Far past the end: as loud as it goes.
    await drag(900, 300);
    expect(onChange.mock.lastCall![1]).toBe(1);
  });

  test('it follows the phone’s own keys', async () => {
    await act(async () => tree.update(element([{ ...media, level: 12 }, ring, notification, alarm])));
    await press('Media', 'decrement');
    expect(onChange.mock.lastCall![1]).toBeCloseTo(0.65);
  });

  test('a tap beside the bars closes it, once', async () => {
    const beside = tree.root.findAll((n) => n.props?.accessibilityLabel === 'Close' && !!n.props.onPress)[0];
    await act(async () => {
      beside.props.onPress();
      beside.props.onPress();
      jest.advanceTimersByTime(4000);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('a tap on the sign beside a slider does the same', async () => {
    const sign = tree.root.findAll((n) => n.props?.testID === 'Ring sign' && !!n.props.onPress)[0];
    await act(async () => sign.props.onPress());
    expect(onChange).toHaveBeenLastCalledWith(ring, 0);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  test('Ring, Vibrate and Silent are chosen here, and the chosen one is not asked for again', async () => {
    const mode = (name: string) => tree.root.findAll((n) => n.props?.accessibilityLabel === name && !!n.props.onPress)[0];
    await act(async () => mode('Ring').props.onPress());
    expect(onRinger).not.toHaveBeenCalled();
    await act(async () => mode('Vibrate').props.onPress());
    expect(onRinger).toHaveBeenLastCalledWith(1);
    await act(async () => tree.update(element([media, ring, notification, alarm], null, 1)));
    expect(mode('Vibrate').props.accessibilityState).toEqual({ checked: true });
    expect(mode('Ring').props.accessibilityState).toEqual({ checked: false });
  });

  test('it says what the sound comes out of, and never a watch', async () => {
    expect(words()).toContain('Playing on this phone');
    await act(async () => tree.update(element([media], 'Buds Air')));
    expect(words()).toContain('Playing on Buds Air');
    await act(async () => tree.update(element([media], 'Fit Watch 3')));
    expect(words()).toContain('Playing on this phone');
  });
});
