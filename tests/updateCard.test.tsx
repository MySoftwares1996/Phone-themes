import { act, create } from 'react-test-renderer';
import { createElement } from 'react';

import { UpdateCard } from '../src/components/UpdateCard';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: null }));

test('the card restarts only when Restart is tapped', () => {
  const onRestart = jest.fn();
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(createElement(UpdateCard, { publishedAt: new Date(0), onRestart }))));
  expect(onRestart).not.toHaveBeenCalled();
  act(() => tree.root.findAll((n) => n.props.accessibilityRole === 'button' && !!n.props.onPress)[0].props.onPress());
  expect(onRestart).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});
