import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit, type CalendarEvent } from '../modules/launcher-kit';
import type { HomeOptions } from './settings/homeOptions';
import { noted } from './support/errorLog';

type Colors = readonly [string, string, string];

/** The home background through the day, all dark enough for white text. */
export const DAY_PARTS: Record<'morning' | 'day' | 'evening' | 'night', Colors> = {
  morning: ['#27335C', '#5A5A8C', '#B57A5C'],
  day: ['#173C5E', '#2C628C', '#4F86A8'],
  evening: ['#2B2350', '#6E3A66', '#A85A48'],
  night: ['#05070F', '#101830', '#223055'],
};

export const dayPart = (now: Date): keyof typeof DAY_PARTS => {
  const h = now.getHours();
  return h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'evening' : 'night';
};

type Festival = {
  greeting: string;
  colors: Colors;
  /** Month and day, for festivals that keep their date every year. */
  date?: [number, number];
  /** For festivals that move: the name of the day's event in the phone's calendar. */
  title?: RegExp;
};

const FESTIVALS: Festival[] = [
  { greeting: 'Happy New Year', colors: ['#14103A', '#4B2A7B', '#B0477E'], date: [1, 1] },
  { greeting: 'Happy Republic Day', colors: ['#8A4A12', '#2A3A5C', '#14603A'], date: [1, 26] },
  { greeting: 'Happy Independence Day', colors: ['#8A4A12', '#2A3A5C', '#14603A'], date: [8, 15] },
  { greeting: 'Merry Christmas', colors: ['#0E3B2A', '#1F5A3C', '#7A1F2B'], date: [12, 25] },
  { greeting: 'Happy Sankranti', colors: ['#3A2A6B', '#A0522D', '#B8860B'], title: /sankranti|pongal/i },
  { greeting: 'Happy Holi', colors: ['#5B2A86', '#B8336A', '#1E7F8C'], title: /\bholi\b/i },
  { greeting: 'Happy Ugadi', colors: ['#14532D', '#4D7C0F', '#A16207'], title: /ugadi|gudi padwa/i },
  { greeting: 'Eid Mubarak', colors: ['#062F2F', '#0F5E55', '#2F8F6B'], title: /\beid\b|\bid-ul|ramzan/i },
  { greeting: 'Happy Ganesh Chaturthi', colors: ['#5C1A1A', '#9A3412', '#B45309'], title: /ganesh|vinayaka/i },
  { greeting: 'Happy Dussehra', colors: ['#4A0E2E', '#8B1E3F', '#B45309'], title: /dussehra|dasara|vijaya ?dashami/i },
  { greeting: 'Happy Diwali', colors: ['#1B0F33', '#5B2A12', '#B7791F'], title: /diwali|deepavali/i },
];

/** Whether an all-day calendar event is the one for `now`'s date (they are stored as midnight UTC). */
const isToday = (event: CalendarEvent, now: Date) => {
  const d = new Date(event.begin);
  return event.allDay && d.getUTCFullYear() === now.getFullYear() && d.getUTCMonth() === now.getMonth() && d.getUTCDate() === now.getDate();
};

export function festivalOn(now: Date, event: CalendarEvent | null): Festival | undefined {
  return FESTIVALS.find(
    (f) =>
      (f.date && f.date[0] === now.getMonth() + 1 && f.date[1] === now.getDate()) ||
      (f.title && !!event && isToday(event, now) && f.title.test(event.title)),
  );
}

/** Whether the work screen is due: Monday to Friday (and Saturday if chosen), within the hours. */
export function isWorkTime(o: Pick<HomeOptions, 'workScreen' | 'workFrom' | 'workTo' | 'workSaturday'>, now: Date) {
  const day = now.getDay();
  const workDay = (day >= 1 && day <= 5) || (day === 6 && o.workSaturday);
  return o.workScreen && workDay && now.getHours() >= o.workFrom && now.getHours() < o.workTo;
}

const sameHour = (a: Date, b: Date) => a.getHours() === b.getHours() && a.toDateString() === b.toDateString();

/**
 * The date and hour: checked each minute and whenever the launcher comes back to the front, and handed on only when
 * the hour is another one. The background, the work screen and a countdown go by nothing finer, and the whole home
 * screen was drawn again each minute.
 */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      clearTimeout(timer);
      const d = new Date();
      setNow((was) => (sameHour(was, d) ? was : d));
      // Right on the minute, and not at all while another app is in front.
      if (AppState.currentState === 'active') timer = setTimeout(tick, 60_000 - (d.getTime() % 60_000) + 50);
    };
    tick();
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? tick() : clearTimeout(timer)));
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, []);
  return now;
}

/** What the home screen's background is now: the colours, and on a festival its greeting. */
export function useScenery(options: Pick<HomeOptions, 'dayNight' | 'festivals'>, theme: Colors, now: Date): { colors: Colors; greeting?: string } {
  const [event, setEvent] = useState<CalendarEvent | null>(null);
  const hour = now.getHours();
  const date = now.toDateString();
  useEffect(() => {
    if (!options.festivals) return;
    LauncherKit?.getNextEventAsync?.()
      ?.then(setEvent)
      .catch(noted('scenery'));
  }, [options.festivals, date, hour]);
  const festival = options.festivals ? festivalOn(now, event) : undefined;
  if (festival) return { colors: festival.colors, greeting: festival.greeting };
  return { colors: options.dayNight ? DAY_PARTS[dayPart(now)] : theme };
}
