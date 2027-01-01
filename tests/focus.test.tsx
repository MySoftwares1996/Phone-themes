// Focus: what is on, for how long, and the wallpaper it brings. Its quiet is Kotlin (FocusModes.kt).
import { shared as mockFake } from './helpers';

let mockHas = true;
jest.mock('../modules/launcher-kit', () => ({
  get LauncherKit() {
    return { ...require('./helpers').shared.kit, focusChanged: mockHas ? () => {} : undefined };
  },
}));

import { focusHome, focusNow, focusPicture, readFocus, saveFocus, turnFocus, untilWords, USUAL } from '../src/focus';
import { beginOwnHome, useWidgetLayout } from '../src/widgets/widgetLayout';
import { averageOf, timeWords } from '../src/screenTime';

beforeEach(() => {
  mockFake.store.clear();
  mockHas = true;
});

test('by hand: until it is switched off, or for a time', () => {
  expect(focusNow()).toBeNull();
  turnFocus('sleep');
  expect(focusNow()).toEqual({ mode: 'sleep', until: 0 });
  expect(untilWords(focusNow()!)).toBe('On');
  turnFocus('driving', 60);
  const on = focusNow()!;
  expect(on.until - Date.now()).toBeGreaterThan(59 * 60_000);
  expect(untilWords(on)).toMatch(/^On until \d+:\d\d [AP]M$/);
  expect(focusNow(on.until + 1)).toBeNull();
  turnFocus(null);
  expect(focusNow()).toBeNull();
});

test('nonsense falls back to the usual', () => {
  mockFake.store.set('focus', JSON.stringify({ work: { calls: 'all of them', from: 7, wallpaper: 'gone', days: 'week', texts: 'everyone' }, sleep: null }));
  expect(readFocus()).toEqual({ ...USUAL, work: { ...USUAL.work, texts: 'everyone' } });
  mockFake.store.set('focus', '{broken');
  expect(readFocus()).toEqual(USUAL);
});

test('its wallpaper shows only while it is on, and never in an app without it', () => {
  saveFocus({ ...USUAL, work: { ...USUAL.work, wallpaper: 'petals-ocean' } });
  expect(focusPicture()).toBeNull();
  turnFocus('work');
  expect(focusPicture()?.id).toBe('petals-ocean');
  turnFocus('personal');
  expect(focusPicture()).toBeNull();
  turnFocus('work');
  mockHas = false;
  expect(focusPicture()).toBeNull();
});

test('times in words, and the usual day', () => {
  expect([0, 20_000, 60_000, 3600_000, 7500_000].map(timeWords)).toEqual(['0 min', 'Under 1 min', '1 min', '1 h', '2 h 5 min']);
  const day = (ms: number) => ({ start: 0, unlocks: 0, apps: ms ? [{ packageName: 'a', ms }] : [] });
  expect(averageOf([day(0), day(100), day(300), day(900)])).toBe(200);
  expect(averageOf([day(0), day(900)])).toBeNull();
});

test('a home screen of its own: it begins as the usual one, and what both show is not deleted for good', () => {
  const { act, create } = require('react-test-renderer') as typeof import('react-test-renderer');
  const usual = [{ id: 'n1', type: 'notes', size: 'small' }, { id: 'h1', type: 'android', size: 'medium', hostId: 7 }, { id: 'n2', type: 'notes', size: 'small' }];
  mockFake.store.set('homeWidgets', JSON.stringify(usual));
  mockFake.store.set('note:n1', '"milk"');
  expect(focusHome(focusNow())).toBe('');
  saveFocus({ ...USUAL, work: { ...USUAL.work, home: 'own' } });
  beginOwnHome('work');
  turnFocus('work');
  expect(focusHome(focusNow())).toBe('work');
  turnFocus('sleep');
  expect(focusHome(focusNow())).toBe('');

  let layout!: ReturnType<typeof useWidgetLayout>;
  const Probe = ({ of }: { of: string }) => {
    layout = useWidgetLayout(of);
    return null;
  };
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<Probe of="work" />)));
  expect(layout.widgets.map((w) => w.id)).toEqual(['n1', 'h1', 'n2']);
  const note = layout.widgets[0];
  act(() => layout.remove('n1'));
  act(() => layout.forget(note));
  // The usual home screen still has it, with what was written in it.
  expect(JSON.parse(mockFake.store.get('homeWidgets')!)).toHaveLength(3);
  expect(JSON.parse(mockFake.store.get('homeWidgets:work')!)).toHaveLength(2);
  expect(mockFake.store.get('note:n1')).toBe('"milk"');
  act(() => tree.unmount());
  act(() => void (tree = create(<Probe of="" />)));
  act(() => layout.remove('n1'));
  act(() => layout.forget(note));
  expect(mockFake.store.get('note:n1')).toBe('');
  // Switched to its own page a second time, what was made of it is still there.
  beginOwnHome('work');
  expect(JSON.parse(mockFake.store.get('homeWidgets:work')!)).toHaveLength(2);
  act(() => tree.unmount());
});
