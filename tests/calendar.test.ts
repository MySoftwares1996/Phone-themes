jest.mock('../modules/launcher-kit', () => ({ LauncherKit: null }));

import { isOverAllDay } from '../src/widgets/useWidgetData';

const allDay = (day: number) => ({ title: 'x', allDay: true, begin: Date.UTC(2026, 11, day), end: Date.UTC(2026, 11, day + 1) });

test('yesterday’s all-day event is over just after midnight, today’s is not', () => {
  const justAfterMidnight = new Date(2026, 11, 24, 0, 35);
  expect(isOverAllDay(allDay(23), justAfterMidnight)).toBe(true);
  expect(isOverAllDay(allDay(24), justAfterMidnight)).toBe(false);
  expect(isOverAllDay({ ...allDay(23), allDay: false }, justAfterMidnight)).toBe(false);
});
