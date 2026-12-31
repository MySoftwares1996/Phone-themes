// The blur behind Search and the app drawer: expo-blur forgets how strong it is to be when it learns what it blurs.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Frost } from '../src/design/Frost';

const mockStrengths: number[] = [];
jest.mock('expo-blur', () => ({
  BlurView: (p: { intensity: number }) => {
    mockStrengths.push(p.intensity);
    return null;
  },
}));

beforeEach(() => {
  mockStrengths.length = 0;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

const draw = (intensity?: number) => {
  let r!: ReactTestRenderer;
  act(() => void (r = create(<Frost intensity={intensity} />)));
  const first = mockStrengths.at(-1)!;
  act(() => void jest.advanceTimersByTime(100));
  act(() => r.unmount());
  return { first, last: mockStrengths.at(-1)! };
};

test('the strength is said once more after the first picture, or all behind the glass stays sharp', () => {
  const { first, last } = draw(80);
  expect(last).toBe(80);
  // Told the very same number, expo-blur would not hear of it again.
  expect(first).not.toBe(last);
  expect(Math.abs(first - last)).toBe(1);
});

test('no blur asked for stays none', () => {
  expect(draw(0)).toEqual({ first: 0, last: 0 });
});
