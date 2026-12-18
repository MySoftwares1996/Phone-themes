import * as Updates from 'expo-updates';
import { Dimensions, Platform } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { quietErrorLines } from './errorLog';
import { tileTapLines } from './tileLog';

/**
 * A problem report the owner can send with Android's share sheet: which build is running, the phone, what the
 * launcher is allowed to do, the last crash and recent errors. No contacts, numbers, notifications or messages
 * are put in it, and it goes nowhere by itself.
 */

const MAX_ERRORS = 15;
type JsError = { time: number; fatal: boolean; text: string };
const errors: JsError[] = [];
let installed = false;

/** Keeps the latest JavaScript errors (in memory) for the report, then lets React Native handle them as usual. */
export function recordJsErrors() {
  if (installed) return;
  installed = true;
  const utils = (globalThis as { ErrorUtils?: { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void } }).ErrorUtils;
  if (!utils) return;
  const previous = utils.getGlobalHandler();
  utils.setGlobalHandler((error, fatal) => {
    try {
      const e = error as { message?: string; stack?: string };
      errors.push({ time: Date.now(), fatal: !!fatal, text: `${e?.message ?? String(error)}\n${(e?.stack ?? '').split('\n').slice(0, 8).join('\n')}` });
      if (errors.length > MAX_ERRORS) errors.shift();
      if (fatal) LauncherKit?.setSetting('lastJsError', JSON.stringify(errors[errors.length - 1]));
    } catch {
      // never let the report get in the way
    }
    previous(error, fatal);
  });
}

function safe<T>(read: () => T, fallback: T): T {
  try {
    return read();
  } catch {
    return fallback;
  }
}

const yesNo = (v: boolean | null | undefined) => (v == null ? 'unknown' : v ? 'yes' : 'no');
const when = (ms: number) => new Date(ms).toLocaleString();

export async function buildReport(): Promise<string> {
  const c = (Platform.constants ?? {}) as Record<string, unknown>;
  const { width, height, scale } = Dimensions.get('window');
  const lines: string[] = [];
  const add = (s = '') => lines.push(s);

  add('Phone Themes Launcher - problem report');
  add(`Made: ${when(Date.now())}`);
  add();
  add('[App]');
  add(`Runtime: ${safe(() => Updates.runtimeVersion, null) ?? 'unknown'}`);
  add(`Update: ${safe(() => Updates.updateId, null) ?? 'built-in'}${safe(() => Updates.createdAt, null) ? ` (${when(Updates.createdAt!.getTime())})` : ''}`);
  add(`Channel: ${safe(() => Updates.channel, null) ?? 'unknown'}`);
  add();
  add('[Phone]');
  add(`${c.Manufacturer ?? ''} ${c.Model ?? ''} (${c.Brand ?? ''})`.trim());
  add(`Android ${c.Release ?? '?'} (API ${Platform.Version})`);
  add(`Screen: ${Math.round(width)}x${Math.round(height)} dp at ${scale}x`);
  add();
  add('[What the launcher may do]');
  const edge = safe(() => LauncherKit?.getEdgeTriggerStatus(), undefined);
  add(`Default home app: ${yesNo(safe(() => LauncherKit?.isDefaultLauncher(), null))}`);
  add(`Default phone app: ${yesNo(safe(() => LauncherKit?.isDefaultDialer(), null))}`);
  add(`Notification access: ${yesNo(safe(() => LauncherKit?.hasNotificationAccess(), null))}`);
  add(`Show over other apps: ${yesNo(safe(() => LauncherKit?.canDrawOverlays(), null))}`);
  add(`Top-edge accessibility service: ${edge ? `${yesNo(edge.topEdgeEnabled)} (running: ${yesNo(edge.topEdge)})` : 'unknown'}`);
  add(`Edge swipe zone: ${edge ? `showing: ${yesNo(edge.showing)}${edge.error ? `, error: ${edge.error}` : ''}` : 'unknown'}`);
  add(`No battery limits: ${yesNo(safe(() => LauncherKit?.isIgnoringBatteryOptimizations?.(), null))}`);
  add();
  add('[Last crash]');
  const crash = safe(() => LauncherKit?.getLastProblem?.(), null);
  add(crash ? `${when(crash.time)}\n${crash.text.split('\n').slice(0, 40).join('\n')}` : 'none recorded');
  const lastFatal = safe(() => LauncherKit?.getSetting('lastJsError'), null);
  if (lastFatal) {
    const e = safe(() => JSON.parse(lastFatal) as JsError, null);
    if (e) add(`Last fatal JavaScript error, ${when(e.time)}:\n${e.text}`);
  }
  const exits = safe(() => LauncherKit?.getExitReasons?.(8) ?? null, null);
  if (exits) {
    add();
    add('[Why the launcher last closed]');
    add(exits.length ? exits.join('\n') : 'nothing recorded');
  }
  add();
  add('[JavaScript errors since the launcher started]');
  if (errors.length === 0) add('none');
  for (const e of errors) add(`${when(e.time)}${e.fatal ? ' (fatal)' : ''}: ${e.text}`);
  add();
  add('[Recent Control Centre switch taps]');
  const taps = tileTapLines();
  add(taps.length ? taps.join('\n') : 'none');
  add();
  add('[Actions that failed quietly: apps that did not open, shares, prompts]');
  const quiet = quietErrorLines();
  add(quiet.length ? quiet.join('\n') : 'none');
  const log = LauncherKit?.getRecentLogAsync ? await LauncherKit.getRecentLogAsync(250).catch(() => null) : null;
  if (log) {
    add();
    add('[Recent warnings and errors from Android]');
    add(log);
  }
  return lines.join('\n');
}
