import { daysLeftInYear, weekNumber } from '../src/lockscreen/widgetValues';

test('week number and days left, at the turn of the year too', () => {
  expect(weekNumber(new Date(2026, 11, 26, 23, 59))).toBe(52);
  expect(weekNumber(new Date(2027, 0, 1))).toBe(53);
  expect(weekNumber(new Date(2027, 0, 4))).toBe(1);
  expect(daysLeftInYear(new Date(2026, 11, 26, 23, 59))).toBe(5);
  expect(daysLeftInYear(new Date(2026, 11, 31))).toBe(0);
  expect(daysLeftInYear(new Date(2027, 0, 1))).toBe(364);
});
