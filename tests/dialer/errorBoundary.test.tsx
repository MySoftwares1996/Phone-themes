import React from 'react';
import {Text} from 'react-native';
import renderer, {act} from 'react-test-renderer';
import {ErrorBoundary} from '../../src/dialer/components/ErrorBoundary';

let explode = true;
function Bomb() {
  if (explode) throw new Error('boom');
  return <Text>fine</Text>;
}
const texts = (t: renderer.ReactTestRenderer) => t.root.findAllByType(Text).map(n => n.props.children).flat();

describe('ErrorBoundary', () => {
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
  afterAll(() => spy.mockRestore());

  test('shows the retry page instead of crashing, and Try Again recovers', () => {
    explode = true;
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<ErrorBoundary><Bomb /></ErrorBoundary>);
    });
    expect(texts(tree)).toContain('Something went wrong');
    explode = false;
    const retry = tree.root.findAll(n => n.props.accessibilityRole === 'button')[0];
    act(() => retry.props.onPress());
    expect(texts(tree)).toContain('fine');
  });

  test('passes children through when nothing is wrong', () => {
    explode = false;
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<ErrorBoundary><Bomb /></ErrorBoundary>);
    });
    expect(texts(tree)).toEqual(['fine']);
  });
});
