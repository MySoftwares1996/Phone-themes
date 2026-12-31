import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit, type CalendarEvent } from '../modules/launcher-kit';
import { focusPicture, useFocus } from './focus';
import type { HomeOptions } from './settings/homeOptions';
import { THEMES, type ThemeId } from './settings/themes';
import { noted } from './support/errorLog';
import { isPhoto, NO_TURNS, turnOf, useTurnTime, useUnlocks, type Turns } from './wallpaper/turns';
import { pictureOf, wallpaperById, type Wallpaper } from './wallpaper/wallpapers';
import { isLockOn } from './lockscreen/config';

type Festival = {
  greeting: string;
  /** The day's wallpaper. */
  picture: string;
  /** Month and day, for festivals that keep their date every year. */
  date?: [number, number];
  /** For festivals that move: the name of the day's event in the phone's calendar. */
  title?: RegExp;
};

const FESTIVALS: Festival[] = [
  { greeting: 'Happy New Year', picture: 'petals-violet', date: [1, 1] },
  { greeting: 'Happy Republic Day', picture: 'petals-dawn', date: [1, 26] },
  { greeting: 'Happy Independence Day', picture: 'petals-dawn', date: [8, 15] },
  { greeting: 'Merry Christmas', picture: 'petals-fern', date: [12, 25] },
  { greeting: 'Happy Sankranti', picture: 'petals-coral', title: /sankranti|pongal/i },
  { greeting: 'Happy Holi', picture: 'petals-violet', title: /\bholi\b/i },
  { greeting: 'Happy Ugadi', picture: 'petals-fern', title: /ugadi|gudi padwa/i },
  { greeting: 'Eid Mubarak', picture: 'petals-fern', title: /\beid\b|\bid-ul|ramzan/i },
  { greeting: 'Happy Ganesh Chaturthi', picture: 'petals-coral', title: /ganesh|vinayaka/i },
  { greeting: 'Happy Dussehra', picture: 'glass-burgundy', title: /dussehra|dasara|vijaya ?dashami/i },
  { greeting: 'Happy Diwali', picture: 'petals-coral', title: /diwali|deepavali/i },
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

/** What hangs behind the home screen: a wallpaper, and over it a photo of one's own ('' for none). */
export type Backdrop = { picture: Wallpaper; photo: string };

/** How much it is darkened, so that the white words on it can always be read. */
export const shadeOf = ({ picture, photo }: Backdrop) => (photo ? 0.3 : picture.shade);

export function backdropOf(s: { theme: ThemeId; wallpaper: string; photo: string; several?: Turns }, now: Date): Backdrop {
  const up = s.wallpaper === 'several' ? turnOf(s.several ?? NO_TURNS, now) : s.wallpaper === 'photo' ? s.photo : s.wallpaper;
  const photo = isPhoto(up) ? up : '';
  return { picture: pictureOf((!photo && up) || THEMES[s.theme].wallpaper, now), photo };
}

/**
 * Turns change with the next lock only, and not while the screen is on: where the home picture is the phone's own wallpaper
 * too, and the launcher's lock screen is there to say when it has gone dark.
 */
export const turnsWait = (phoneWallpaper?: boolean) => !!phoneWallpaper && isLockOn();

/** The home screen's backdrop now, and on a festival its greeting. */
export function useScenery(settings: Pick<HomeOptions, 'wallpaper' | 'photo' | 'several' | 'festivals'> & { theme: ThemeId; phoneWallpaper?: boolean }, now: Date): Backdrop & { greeting?: string } {
  const [event, setEvent] = useState<CalendarEvent | null>(null);
  const hour = now.getHours();
  const date = now.toDateString();
  useEffect(() => {
    if (!settings.festivals) return;
    LauncherKit?.getNextEventAsync?.()
      ?.then(setEvent)
      .catch(noted('scenery'));
  }, [settings.festivals, date, hour]);
  const festival = settings.festivals ? festivalOn(now, event) : undefined;
  const several = settings.wallpaper === 'several';
  const pace = several ? settings.several.pace : settings.wallpaper === 'shuffle' ? '1h' : null;
  // Also the phone's own wallpaper: the next one comes with the next lock, and never one on the way home and another there.
  const turn = useTurnTime(pace, turnsWait(settings.phoneWallpaper), settings.several);
  useUnlocks();
  const { picture, photo } = backdropOf(settings, pace ? turn : now);
  // A Focus with a wallpaper of its own goes before everything.
  const focus = focusPicture(useFocus());
  if (focus) return { picture: focus, photo: '', greeting: festival?.greeting };
  // Wallpapers chosen to take turns go on with that on a festival too, as on the lock screen; the greeting comes all the same.
  return { picture: (!several && festival && wallpaperById(festival.picture)) || picture, photo, greeting: festival?.greeting };
}
