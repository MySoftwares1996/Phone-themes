import { festivalOn, isWorkTime } from '../src/scenery';
import { dayPart } from '../src/wallpaper/wallpapers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: null }));

const at = (month: number, day: number, hour = 12) => new Date(2027, month - 1, day, hour);
const allDay = (title: string, month: number, day: number) => ({ title, begin: Date.UTC(2027, month - 1, day), end: 0, allDay: true });

test('the time of day', () => {
  expect([4, 5, 11, 17, 20].map((h) => dayPart(at(3, 1, h)))).toEqual(['night', 'morning', 'day', 'evening', 'night']);
});

test('festivals: by date, or by the name of today in the calendar', () => {
  expect(festivalOn(at(12, 25), null)?.greeting).toBe('Merry Christmas');
  expect(festivalOn(at(12, 24), allDay('Christmas Eve', 12, 24))).toBeUndefined();
  expect(festivalOn(at(10, 29), allDay('Diwali', 10, 29))?.greeting).toBe('Happy Diwali');
  expect(festivalOn(at(10, 28), allDay('Diwali', 10, 29))).toBeUndefined();
  expect(festivalOn(at(10, 29), { ...allDay('Diwali shopping', 10, 29), allDay: false })).toBeUndefined();
});

test('the work screen is due on work days within the hours', () => {
  const on = { workScreen: true, workFrom: 9 as const, workTo: 18 as const, workSaturday: false };
  // 1 March 2027 is a Monday, 6 March a Saturday.
  expect([8, 9, 17, 18].map((h) => isWorkTime(on, at(3, 1, h)))).toEqual([false, true, true, false]);
  expect(isWorkTime(on, at(3, 6))).toBe(false);
  expect(isWorkTime({ ...on, workSaturday: true }, at(3, 6))).toBe(true);
  expect(isWorkTime({ ...on, workScreen: false }, at(3, 1))).toBe(false);
});
