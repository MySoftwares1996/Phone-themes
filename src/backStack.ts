import { useEffect, useRef } from 'react';

/**
 * Small screens inside the home screen (widget edit mode, a home page that isn't the main one) that Android's Back
 * should leave first. The home screen's own Back handler asks this list after its sheets (Settings, panels, the app
 * screen) are closed; the one added last answers first.
 */
type Layer = { fn: () => void };
const layers: Layer[] = [];

/** Runs the newest layer's Back action. False when there is none. */
export function runBackLayer(): boolean {
  const top = layers[layers.length - 1];
  if (!top) return false;
  top.fn();
  return true;
}

/** While [active], Back runs [onBack] (after the sheets on top of it are closed). */
export function useBackLayer(active: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    if (!active) return;
    const layer: Layer = { fn: () => latest.current() };
    layers.push(layer);
    return () => {
      const i = layers.indexOf(layer);
      if (i >= 0) layers.splice(i, 1);
    };
  }, [active]);
}

/**
 * Pages inside a sheet that sits over the home screen (a Settings page, the app screen's search). Kept apart from
 * the home layers above, so Back in a sheet never moves the home screen's pages instead. One list per sheet name.
 */
const sheets = new Map<string, Layer[]>();

/** Runs the sheet's newest page-back action. False when the sheet has no inner page open. */
export function runSheetLayer(sheet: string): boolean {
  const list = sheets.get(sheet);
  const top = list?.[list.length - 1];
  if (!top) return false;
  top.fn();
  return true;
}

/** While [active], Back inside [sheet] runs [onBack] instead of closing the sheet. */
export function useSheetLayer(sheet: string, active: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    if (!active) return;
    const layer: Layer = { fn: () => latest.current() };
    const list = sheets.get(sheet) ?? [];
    list.push(layer);
    sheets.set(sheet, list);
    return () => {
      const i = list.indexOf(layer);
      if (i >= 0) list.splice(i, 1);
    };
  }, [sheet, active]);
}
