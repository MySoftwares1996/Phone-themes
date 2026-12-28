import { searchApps } from '../src/searchApps';

const apps = ['Scan Camera', 'Camera', 'Recam', 'Calendar', 'Maps'].map((label) => ({ label }));
const names = (q: string) => searchApps(apps, q).map((a) => a.label);

test('names starting with what was typed come first, then words, then the rest', () => {
  expect(names(' Cam ')).toEqual(['Camera', 'Scan Camera', 'Recam']);
  expect(names('ca')).toEqual(['Camera', 'Calendar', 'Scan Camera', 'Recam']);
});

test('nothing typed or nothing matching gives nothing', () => {
  expect(names('  ')).toEqual([]);
  expect(names('zzz')).toEqual([]);
});
