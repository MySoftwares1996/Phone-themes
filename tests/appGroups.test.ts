import { groupApps, groupName } from '../src/appGroups';

const app = (label: string, packageName = `x.${label}`) => ({ label, packageName }) as never;

test('the last known word of the name decides, with a few whole names that would mislead', () => {
  expect(groupName(app('WhatsApp'))).toBe('Social');
  expect(groupName(app('ChatGPT'))).toBe('Productivity & Finance');
  expect(groupName(app('Amazon'))).toBe('Shopping & Travel');
  expect(groupName(app('Amazon Music'))).toBe('Entertainment');
  expect(groupName(app('Google Pay'))).toBe('Productivity & Finance');
  expect(groupName(app('Clone Phone'))).toBe('Utilities');
  expect(groupName(app('Play Store'))).toBe('Utilities');
  expect(groupName(app('Adobe Acrobat'))).toBe('Productivity & Finance');
  expect(groupName(app('My Airtel'))).toBe('Utilities');
  expect(groupName(app('Chrome'))).toBe('Utilities');
  expect(groupName(app('Calculator'))).toBe('Utilities');
  expect(groupName(app('DigiLocker'))).toBe('Information & Reading');
});

test('the package name is the second guess, and the phone’s own apps fall back to Phone System', () => {
  expect(groupName(app('YONO Lite', 'com.sbi.lotusintouch'))).toBe('Productivity & Finance');
  expect(groupName(app('Zzz', 'com.coloros.something'))).toBe('Utilities');
  expect(groupName(app('Zzz', 'com.example.zzz'))).toBe('Other');
});

test('camera and photo apps are kept apart from videos and music', () => {
  for (const name of ['Camera', 'Photos', 'Gallery']) expect(groupName(app(name))).toBe('Creativity');
  const media = ['Pocket FM', 'YouTube', 'aha', 'Airtel Xstream Play', 'Amazon Music', 'Google TV', 'JioHotstar', 'JioSaavn', 'Music', 'Netflix', 'Prime Video', 'Sun NXT', 'Videos'];
  for (const name of media) {
    const id = name === 'Sun NXT' ? 'com.suntv.sunnxt' : 'a.zzz';
    expect([name, groupName(app(name, id))]).toEqual([name, 'Entertainment']);
  }
});

test('banking, entertainment, office and tool apps are not left in Other', () => {
  const want = { OneScore: 'Productivity & Finance', 'RBL MyBank': 'Productivity & Finance', BookMyShow: 'Entertainment', 'Zee 5': 'Entertainment', Documents: 'Productivity & Finance', ORoaming: 'Utilities', Tools: 'Utilities' };
  for (const [name, group] of Object.entries(want)) expect([name, groupName(app(name, 'a.zzz'))]).toEqual([name, group]);
});

test('only groups with apps are listed, and every app is in one', () => {
  const groups = groupApps([app('Zzz', 'a.zzz'), app('Chess'), app('Gmail')]);
  expect(groups.map((g) => g.name)).toEqual(['Social', 'Games', 'Other']);
  expect(groups.flatMap((g) => g.apps)).toHaveLength(3);
});

test('an app moved under an older group name stays in the box that took it in', () => {
  const groups = groupApps([app('Zzz', 'a.zzz')], { 'a.zzz': 'Banking' });
  expect(groups.map((g) => g.name)).toEqual(['Productivity & Finance']);
});
