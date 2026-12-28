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

test('no screen takes Text or TextInput from react-native itself, which would miss the font', () => {
  const fs = require('fs');
  const path = require('path');
  const files = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e: any) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  const wrong = [...files('src'), 'App.tsx'].filter((file) => {
    if (!file.endsWith('.tsx')) return false;
    const imports = fs.readFileSync(file, 'utf8').match(/import \{[^}]*\} from 'react-native';/g) ?? [];
    return imports.some((i: string) => /[{,]\s*Text(Input)?\s*[,}]/.test(i));
  });
  expect(wrong).toEqual([]);
});
