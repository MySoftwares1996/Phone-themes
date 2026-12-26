import { act, create } from 'react-test-renderer';

jest.mock('../../src/dialer/components/ui', () => ({ Aurora: 'Aurora' }));

import { HOLD_MS, SKIES, Sky } from '../../src/dialer/incall/Sky';

test('the sky behind a call passes through all six colours and comes round again', () => {
  jest.useFakeTimers();
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<Sky />)));
  const top = () => tree.root.findAll((n) => (n.type as unknown) === 'Aurora')[1].props.base;
  const seen = [top()];
  for (let i = 0; i < SKIES.length; i++) {
    act(() => void jest.advanceTimersByTime(HOLD_MS));
    seen.push(top());
  }
  expect(seen).toEqual([...SKIES, SKIES[0]].map((s) => s.base));
  act(() => tree.unmount());
  jest.useRealTimers();
});
