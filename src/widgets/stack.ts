import { WIDGET_INFO, WIDGET_TYPES, type PlacedWidget, type WidgetSize, type WidgetType } from './widgetLayout';

/** The most widgets in one place. */
export const MOST = 6;
/** An app's widget needs its app, and another app's widget takes every touch itself. */
const ALONE: WidgetType[] = ['app', 'android', 'shortcuts'];

/** What can share a place of that size. */
export const stackable = (size: WidgetSize) => WIDGET_TYPES.filter((t) => !ALONE.includes(t) && WIDGET_INFO[t].sizes.includes(size));
export const canStack = (w: PlacedWidget) => w.type !== 'android' && w.type !== 'shortcuts';

/** The widgets of one place, its own first, each as large as the place. Those that cannot be that large wait until they can. */
export function inPlace(w: PlacedWidget): PlacedWidget[] {
  if (!w.stack?.length || !canStack(w)) return [w];
  return [w, ...w.stack.filter((s) => WIDGET_INFO[s.type]?.sizes.includes(w.size)).map((s) => ({ ...s, size: w.size, step: w.step, page: w.page }))];
}

/** One more widget into the place, or out of it again. */
export function withStack(w: PlacedWidget, type: WidgetType, id: string): PlacedWidget {
  const rest = w.stack ?? [];
  const next = rest.some((s) => s.type === type) ? rest.filter((s) => s.type !== type) : [...rest, { id, type, size: w.size }];
  const { stack: _, ...alone } = w;
  return next.length ? { ...w, stack: next } : alone;
}

export type Now = { hour: number; playing: boolean; battery: number | null; charging: boolean; eventIn: number | null };
/** "Right one first": the widget that fits the moment; the place's own one when nothing does. */
export function rightOne(types: WidgetType[], now: Now): number {
  const want: (WidgetType | false)[] = [
    now.playing && 'music',
    now.battery !== null && now.battery <= 20 && !now.charging && 'battery',
    now.eventIn !== null && now.eventIn <= 60 && 'calendar',
    now.hour >= 5 && now.hour < 10 && 'weather',
    now.hour >= 18 && now.hour < 21 && 'steps',
    now.hour >= 21 && now.hour < 24 && 'money',
  ];
  for (const t of want) if (t && types.includes(t)) return types.indexOf(t);
  return 0;
}
