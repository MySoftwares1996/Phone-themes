import { readInLine } from '../src/iconLine';

/** Lets everything that is due happen. */
const soon = () => new Promise((r) => setTimeout(r, 0));

/** The phone: what was asked of it, answered by hand. */
function phone() {
  const open: { key: string; give: (uri: string) => void; fail: () => void }[] = [];
  const all: string[] = [];
  const read = (key: string) =>
    readInLine(key, () => {
      all.push(key);
      return new Promise<string>((give, no) => open.push({ key, give, fail: () => no(new Error('gone')) }));
    });
  return { open, all, read };
}

test('of a hundred icons two at most stand in the phone’s line, and all of them come', async () => {
  const { open, all, read } = phone();
  const got = Array.from({ length: 100 }, (_, i) => read(`app${i}`));
  await soon();
  expect(all).toEqual(['app0', 'app1']);
  while (open.length > 0) {
    expect(open.length).toBeLessThanOrEqual(2);
    const one = open.shift()!;
    one.give(`icon of ${one.key}`);
    await soon();
  }
  expect(await Promise.all(got)).toEqual(Array.from({ length: 100 }, (_, i) => `icon of app${i}`));
  expect(all).toHaveLength(100);
});

test('an app that stands in several places is read once, and again when asked later', async () => {
  const { open, all, read } = phone();
  const [a, b] = [read('one'), read('one')];
  await soon();
  expect(all).toEqual(['one']);
  open.shift()!.give('its icon');
  expect(await Promise.all([a, b])).toEqual(['its icon', 'its icon']);
  void read('one');
  await soon();
  expect(all).toEqual(['one', 'one']);
  open.shift()!.give('its icon');
  await soon();
});

test('one that can’t be read lets the others through', async () => {
  const { open, all, read } = phone();
  const first = read('gone');
  const rest = ['a', 'b', 'c'].map(read);
  await soon();
  open.shift()!.fail();
  await expect(first).rejects.toThrow('gone');
  await soon();
  expect(all).toEqual(['gone', 'a', 'b']);
  open.splice(0).forEach((x) => x.give(x.key));
  await soon();
  open.splice(0).forEach((x) => x.give(x.key));
  expect(await Promise.all(rest)).toEqual(['a', 'b', 'c']);
});
