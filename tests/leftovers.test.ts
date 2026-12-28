import { isLeftover } from '../src/controlcenter/leftovers';

const sweep = [{ at: 1000, packages: new Set(['a']), seen: new Set(['a1', 'a2']) }];
const note = (key: string, packageName: string, postTime: number, clearable = true) => ({ key, packageName, postTime, clearable });

test('only what was hidden behind the cleared notifications counts as left over', () => {
  expect(isLeftover(note('summary', 'a', 900), sweep)).toBe(true);
  // New since, another app's, one that was on show, and one that cannot be cleared.
  expect(isLeftover(note('new', 'a', 1100), sweep)).toBe(false);
  expect(isLeftover(note('b1', 'b', 900), sweep)).toBe(false);
  expect(isLeftover(note('a2', 'a', 900), sweep)).toBe(false);
  expect(isLeftover(note('ongoing', 'a', 900, false), sweep)).toBe(false);
});
