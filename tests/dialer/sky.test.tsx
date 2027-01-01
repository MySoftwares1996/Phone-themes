import { act, create } from 'react-test-renderer';

jest.mock('../../src/dialer/components/ui', () => ({ Aurora: 'Aurora' }));

import { HOLD_MS, SKIES, Sky } from '../../src/dialer/incall/Sky';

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
