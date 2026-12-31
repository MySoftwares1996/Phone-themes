// What Android moves by itself takes numbers only: "100%" is lost on the phone, though a browser shows it well.
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [join(dir, f.name)] : []));

test('no page is moved by a part of its width', () => {
  const bad = files(join(__dirname, '../src')).filter((f) => /translate[XY]:[^\n]*outputRange: \[[^\]]*%/.test(readFileSync(f, 'utf8')));
  expect(bad).toEqual([]);
});
