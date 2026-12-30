#!/bin/bash
# after.sh <copy>: made-up data for the sheet of all widgets, in the test build's copy only. The next sync puts the project's files back.
B=$1; cd $B/src/widgets
[ -e realWidgetData.ts ] && grep -q "createContext" useWidgetData.ts || true
cp /home/user/Phone-themes/src/widgets/useWidgetData.ts realWidgetData.ts; cp /home/user/Phone-themes/src/widgets/personalData.ts realPersonalData.ts
cat > fake.ts <<'T'
import { createContext } from 'react';
export const Fake = createContext<any>(null);
T
cat > useWidgetData.ts <<'T'
export * from './realWidgetData';
import { useContext } from 'react';
import * as real from './realWidgetData';
import { Fake } from './fake';
const nil = () => {};
export function useWeather(a: boolean) { const f = useContext(Fake); const r = real.useWeather(a && !f?.weather); return f?.weather ? { state: f.weather, request: nil } : r; }
export function useNextEvent(a: boolean) { const f = useContext(Fake); const r = real.useNextEvent(a && !f?.calendar); return f?.calendar ? { state: f.calendar, request: nil } : r; }
export function useNowPlaying(a: boolean, b?: boolean) { const f = useContext(Fake); const r = real.useNowPlaying(a && !f?.music, b); return f?.music ? { ...r, ...f.music } : r; }
export function lastMusic() { const f = useContext(Fake); return f && 'last' in f ? f.last : real.lastMusic(); }
export function useBattery(a: boolean) { const f = useContext(Fake); const r = real.useBattery(a && !f?.battery); return f?.battery ?? r; }
export function useFavourites(a: boolean) { const f = useContext(Fake); const has = f && 'people' in f; const r = real.useFavourites(a && !has); return has ? { people: f.people, request: nil } : r; }
export function useRecentCalls(a: boolean) { const f = useContext(Fake); const has = f && 'calls' in f; const r = real.useRecentCalls(a && !has); return has ? { calls: f.calls, request: nil } : r; }
export function useSteps(a: boolean) { const f = useContext(Fake); const r = real.useSteps(a && !f?.steps); return f?.steps ? { ...r, ...f.steps } : r; }
T
cat > personalData.ts <<'T'
export * from './realPersonalData';
import { useContext } from 'react';
import * as real from './realPersonalData';
import { Fake } from './fake';
export function useStored<T>(key: string, fallback: T) { const f = useContext(Fake); const r = real.useStored(key, fallback); return f && 'stored' in f ? ([f.stored, () => {}] as any) : r; }
T
cp $S/allw/index.sheet.tsx $B/index.sheet.tsx
