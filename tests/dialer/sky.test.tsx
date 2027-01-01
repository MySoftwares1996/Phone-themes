import { act, create } from 'react-test-renderer';

import { HOLD_MS, SKIES, Sky } from '../../src/dialer/incall/Sky';

jest.mock('../../src/dialer/components/ui', () => ({ Aurora: 'Aurora' }));
let mockFront: (screen: string | null) => void = () => {};
jest.mock('../../src/dialer/native', () => ({
  ...jest.requireActual('../../src/dialer/native'),
  onFront: (told: typeof mockFront) => ((mockFront = told), () => {}),
}));

test('the sky behind a call passes through all six colours and comes round again', () => {
  jest.useFakeTimers();
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<Sky />)));
  const top = () => tree.root.findAll((n) => (n.type as unknown) === 'Aurora').at(-1)!.props.base;
  const seen = [top()];
  for (let i = 0; i < SKIES.length; i++) {
    act(() => void jest.advanceTimersByTime(HOLD_MS));
    seen.push(top());
  }
  expect(seen).toEqual([...SKIES, SKIES[0]].map((s) => s.base));
  act(() => tree.unmount());
  jest.useRealTimers();
});

test('the call screen that comes back out of the pill has the sky it had', () => {
  jest.useFakeTimers();
  let tree!: ReturnType<typeof create>;
  const skies = () => tree.root.findAll((n) => (n.type as unknown) === 'Aurora').map((n) => n.props.base);
  act(() => void (tree = create(<Sky />)));
  act(() => void jest.advanceTimersByTime(HOLD_MS * 2));
  const had = skies().at(-1);
  act(() => tree.unmount());
  act(() => void jest.advanceTimersByTime(20_000));
  act(() => void (tree = create(<Sky />)));
  expect(skies()).toEqual([had]);
  act(() => tree.unmount());
  // A call long after that begins with the first colour again.
  act(() => void jest.advanceTimersByTime(90_000));
  act(() => void (tree = create(<Sky />)));
  expect(skies()).toEqual([SKIES[0].base]);
  act(() => tree.unmount());
  jest.useRealTimers();
});

test('it stands still while the call is in the pill, and goes on from there', () => {
  jest.useFakeTimers();
  let tree!: ReturnType<typeof create>;
  const top = () => tree.root.findAll((n) => (n.type as unknown) === 'Aurora').at(-1)!.props.base;
  act(() => void jest.advanceTimersByTime(90_000));
  act(() => void (tree = create(<Sky />)));
  act(() => void jest.advanceTimersByTime(HOLD_MS));
  expect(top()).toBe(SKIES[1].base);
  act(() => mockFront(null));
  act(() => void jest.advanceTimersByTime(HOLD_MS * 3));
  expect(top()).toBe(SKIES[1].base);
  act(() => mockFront('incall'));
  act(() => void jest.advanceTimersByTime(HOLD_MS));
  expect(top()).toBe(SKIES[2].base);
  act(() => tree.unmount());
  jest.useRealTimers();
});
