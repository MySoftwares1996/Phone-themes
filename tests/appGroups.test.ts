import { groupApps, groupName } from '../src/appGroups';

const app = (label: string, packageName = `x.${label}`) => ({ label, packageName }) as never;

test('the last known word of the name decides, with a few whole names that would mislead', () => {
  expect(groupName(app('WhatsApp'))).toBe('Social');
  expect(groupName(app('ChatGPT'))).toBe('AI');
  expect(groupName(app('Amazon'))).toBe('Shopping');
  expect(groupName(app('Amazon Music'))).toBe('Entertainment');
  expect(groupName(app('Google Pay'))).toBe('Banking');
  expect(groupName(app('Clone Phone'))).toBe('Phone System');
  expect(groupName(app('Play Store'))).toBe('Phone System');
  expect(groupName(app('Adobe Acrobat'))).toBe('Work');
  expect(groupName(app('My Airtel'))).toBe('Mobile & SIM');
  expect(groupName(app('Chrome'))).toBe('Browsers & Search');
  expect(groupName(app('Calculator'))).toBe('Utilities');
  expect(groupName(app('DigiLocker'))).toBe('Government');
});

test('the package name is the second guess, and the phone’s own apps fall back to Phone System', () => {
  expect(groupName(app('YONO Lite', 'com.sbi.lotusintouch'))).toBe('Banking');
  expect(groupName(app('Zzz', 'com.coloros.something'))).toBe('Phone System');
  expect(groupName(app('Zzz', 'com.example.zzz'))).toBe('Other');
});

test('camera and photo apps are kept apart from videos and music', () => {
  for (const name of ['Camera', 'Photos', 'Gallery']) expect(groupName(app(name))).toBe('Photos & Camera');
  const media = ['Pocket FM', 'YouTube', 'aha', 'Airtel Xstream Play', 'Amazon Music', 'Google TV', 'JioHotstar', 'JioSaavn', 'Music', 'Netflix', 'Prime Video', 'Sun NXT', 'Videos'];
  for (const name of media) {
    const id = name === 'Sun NXT' ? 'com.suntv.sunnxt' : 'a.zzz';
    expect([name, groupName(app(name, id))]).toEqual([name, 'Entertainment']);
  }
});

test('banking, entertainment, office and tool apps are not left in Other', () => {
  const want = { OneScore: 'Banking', 'RBL MyBank': 'Banking', BookMyShow: 'Entertainment', 'Zee 5': 'Entertainment', Documents: 'Work', ORoaming: 'Mobile & SIM', Tools: 'Utilities' };
  for (const [name, group] of Object.entries(want)) expect([name, groupName(app(name, 'a.zzz'))]).toEqual([name, group]);
});

test('only groups with apps are listed, and every app is in one', () => {
  const groups = groupApps([app('Zzz', 'a.zzz'), app('Chess'), app('Gmail')]);
  expect(groups.map((g) => g.name)).toEqual(['Social', 'Games', 'Other']);
  expect(groups.flatMap((g) => g.apps)).toHaveLength(3);
});

test('each kind of app has a box of its own, and an older box name still counts', () => {
  expect(groupName(app('Apollo 247 Health Store'))).toBe('Health');
  expect(groupName(app('District'))).toBe('Entertainment');
  expect(groupName(app('IRCTC Rail Connect'))).toBe('Food & Travel');
  expect(groupName(app('AJIO'))).toBe('Shopping');
  expect(groupApps([app('Zzz', 'a.zzz')], { 'a.zzz': 'Creativity' }).map((g) => g.name)).toEqual(['Photos & Camera']);
});
