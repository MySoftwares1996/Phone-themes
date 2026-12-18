import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';

import { runBackLayer, useBackLayer } from '../src/backStack';

function Layer({ active, onBack }: { active: boolean; onBack: () => void }) {
  useBackLayer(active, onBack);
  return <Text>layer</Text>;
}

describe('Back layers inside the home screen', () => {
  it('does nothing when no layer is open', () => {
    expect(runBackLayer()).toBe(false);
  });

  it('runs the newest layer first, then the one under it, and stops when they are gone', () => {
    const calls: string[] = [];
    let tree!: ReturnType<typeof create>;
    const render = (page: boolean, edit: boolean) =>
      act(() => {
        const el = (
          <>
            <Layer active={page} onBack={() => (calls.push('page'), render(false, edit))} />
            <Layer active={edit} onBack={() => (calls.push('edit'), render(page, false))} />
          </>
        );
        if (tree) tree.update(el);
        else tree = create(el);
      });
    render(true, false);
    render(true, true); // edit mode entered after the page moved off the main one
    expect(runBackLayer()).toBe(true);
    expect(calls).toEqual(['edit']);
    expect(runBackLayer()).toBe(true);
    expect(calls).toEqual(['edit', 'page']);
    expect(runBackLayer()).toBe(false);
    act(() => tree.unmount());
  });
});
