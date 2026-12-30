// What keeps the openings smooth: nothing is drawn anew while something is on its way (the owner's film of 30 Dec).
import { createElement } from 'react';
import { Animated, Text, type ViewStyle } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Arrival, Arrives, AsPictures } from '../src/controlcenter/Arrives';
import { SheetController } from '../src/hooks/useHomeSheets';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: null }));

let tree: ReactTestRenderer | undefined;
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  act(() => tree?.unmount());
  tree = undefined;
  jest.useRealTimers();
});

const part = (pictures: boolean | null, style: ViewStyle) =>
  createElement(Arrival, { value: new Animated.Value(0) }, createElement(AsPictures, { value: pictures }, createElement(Arrives, { order: 1, style, children: createElement(Text, null, 'in it') })));
const hosts = () => tree!.root.findAll((n) => typeof n.type === 'string' && String(n.type) !== 'Text').map((n) => n.props);
const flat = (style: unknown): Record<string, unknown> => Object.assign({}, ...[style].flat(9).filter(Boolean));

test('a part of a centre is one picture while it comes, in the same place and with room round it', () => {
  const style = { width: 60, alignItems: 'center', gap: 4 } as const;
  act(() => void (tree = create(part(true, style))));
  const [outer, inner] = hosts();
  expect(flat(outer.style)).toEqual({ width: 60 });
  expect(flat(inner.style)).toMatchObject({ alignItems: 'center', gap: 4, margin: -12, padding: 12 });
  expect([outer.pointerEvents, inner.pointerEvents, inner.renderToHardwareTextureAndroid]).toEqual(['box-none', 'box-none', true]);
  act(() => tree!.update(part(false, style)));
  expect(hosts()[1].renderToHardwareTextureAndroid).toBe(false);
});

test('elsewhere a part stays what it was', () => {
  act(() => void (tree = create(part(null, { width: 60 }))));
  expect(hosts()).toHaveLength(1);
  expect(hosts()[0].renderToHardwareTextureAndroid).toBeUndefined();
});

test('the app drawer sets off before the home screen is told, and says when it has arrived', () => {
  const said: string[] = [];
  const spring = jest.spyOn(Animated, 'spring').mockImplementation(() => ({ start: () => void said.push('sets off') }) as never);
  try {
    const sheet = new SheetController(800);
    sheet.subscribe(() => said.push(sheet.moving() ? 'moves' : 'rests'));
    sheet.setOnChange((open) => said.push(`open ${open}`), (open) => said.push(`arrived ${open}`));
    sheet.trackFromHome(-40);
    sheet.trackFromHome(-90);
    sheet.releaseFromHome(-200, -1);
    expect(said).toEqual(['moves', 'sets off', 'open true']);
    // The phone may not say that it has arrived.
    jest.advanceTimersByTime(3000);
    expect(said.slice(3)).toEqual(['rests', 'arrived true']);
  } finally {
    spring.mockRestore();
  }
});
