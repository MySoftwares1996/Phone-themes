// A text that is given less height than its letters need is cut off at its foot: "ABC" under the keys of a call was.
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : /\.tsx?$/.test(f) ? [join(dir, f)] : []));
const figure = (style: string, name: string) => Number(new RegExp(`(?<![A-Za-z])${name}:\\s*([\\d.]+)\\b`).exec(style)?.[1] ?? NaN);

test('no text has less height than its letters', () => {
  const low = files(join(__dirname, '../src')).flatMap((f) =>
    (readFileSync(f, 'utf8').match(/\{[^{}]*fontSize:[^{}]*\}/g) ?? []).filter((s) => figure(s, 'height') < figure(s, 'fontSize') * 1.2).map((s) => `${f}: ${s}`));
  expect(low).toEqual([]);
});
