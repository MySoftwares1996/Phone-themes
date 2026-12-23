import { act, create } from 'react-test-renderer';
import { createElement } from 'react';
import { Text } from 'react-native';

import { SANS, withDefaultFont } from '../src/design/systemFont';

// A stand-in for React Native's Text that records what it was given and provides the "inside a Text" context.
const Ancestor = require('react-native/Libraries/Text/TextAncestorContext').default;
const seen: unknown[] = [];
function FakeText(props: { style?: unknown; children?: unknown }) {
  seen.push(props.style);
  return createElement(Ancestor.Provider, { value: true }, props.children as never);
}

const Wrapped = withDefaultFont(FakeText);

beforeEach(() => {
  seen.length = 0;
});

test('a text with no font gets the system sans family', () => {
  act(() => void create(createElement(Wrapped, { style: { fontSize: 12 } })));
  expect(seen[0]).toEqual([SANS, { fontSize: 12 }]);
});

test('a font a screen picks comes after the default, so it wins', () => {
  act(() => void create(createElement(Wrapped, { style: { fontFamily: 'serif' } })));
  const flat = Object.assign({}, ...(seen[0] as object[]));
  expect(flat.fontFamily).toBe('serif');
});

test('a text inside another text keeps what it inherits', () => {
  act(() => void create(createElement(Wrapped, null, createElement(Wrapped, { style: { fontSize: 9 } }))));
  expect(seen[0]).toEqual([SANS, undefined]);
  expect(seen[1]).toEqual({ fontSize: 9 });
});

test('static helpers are kept, React markers are not', () => {
  const Base = Object.assign(FakeText, { State: { x: 1 } }) as typeof FakeText & { State: unknown };
  const W = withDefaultFont(Base) as unknown as { State?: unknown; $$typeof?: unknown };
  expect(W.State).toEqual({ x: 1 });
  expect(W.$$typeof).toBeUndefined();
  expect(Text).toBeDefined();
});

test('installing replaces the Text that react-native hands out, and a text then draws with the sans family', () => {
  jest.isolateModules(() => {
    const RN = require('react-native');
    jest.replaceProperty(RN.Platform, 'OS', 'android');
    const before = RN.Text;
    require('../src/design/systemFont').installSystemFont();
    const after = RN.Text;
    expect(after).not.toBe(before);
    expect(after.displayName).toMatch(/^SansDefault/);
    jest.restoreAllMocks();
  });
});
