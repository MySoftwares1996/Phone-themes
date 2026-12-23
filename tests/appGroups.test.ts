import { groupApps, groupName } from '../src/appGroups';

const app = (label: string, packageName = `x.${label}`) => ({ label, packageName }) as never;

test('apps are grouped by their name, then their package, and short words need a whole word', () => {
  expect(groupName(app('WhatsApp'))).toBe('Social');
  expect(groupName(app('Google Pay'))).toBe('Banking');
  expect(groupName(app('YONO', 'com.sbi.lotusintouch'))).toBe('Banking');
  expect(groupName(app('Player'))).toBe('Media');
  expect(groupName(app('Zzz', 'com.example.zzz'))).toBe('Other');
});

test('only groups with apps are listed, and every app is in one', () => {
  const groups = groupApps([app('Zzz', 'a.zzz'), app('Chess'), app('Gmail')]);
  expect(groups.map((g) => g.name)).toEqual(['Social', 'Games', 'Other']);
  expect(groups.flatMap((g) => g.apps)).toHaveLength(3);
});
