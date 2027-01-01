import {useEffect, useState, useSyncExternalStore} from 'react';
import {AudioState, CALL_STATE, CallUi, EndedCall, front, Native, onNative, quiet} from './native';

/** When this recording began. Kept outside the screens, which Android may draw afresh during a call. */
let recordingBegan = 0;
export const recordingSince = () => (recordingBegan ||= Date.now());

interface Heard {
  ui: CallUi | null;
  audio: AudioState | null;
  ended: EndedCall | null;
  recording: boolean;
  /** Answered here, and not connected yet: the phone goes on saying that it rings until the network has done that. */
  taken: boolean;
}

/**
 * What the native CallManager said last, for all screens. Listened to without a pause from the first use on: a call screen that
 * asks only as it opens stood empty for 0.8 s (every question waits in one line with all others the app has).
 */
let heard: Heard = {ui: null, audio: null, ended: null, recording: false, taken: false};
const told: Record<keyof Heard, number> = {ui: 0, audio: 0, ended: 0, recording: 0, taken: 0};
const screens = new Set<() => void>();

/**
 * The call's page has been on the screen. Out of the pill its picture grows over the screen: a page that came in softly once more
 * stood double under that.
 */
let pageShown = false;
export const pageWasShown = () => pageShown;
export const showsPage = () => void (pageShown = true);

function note<K extends keyof Heard>(key: K, value: Heard[K]) {
  if (JSON.stringify(value) === JSON.stringify(heard[key])) return;
  const before = heard.ui;
  heard = {...heard, [key]: value};
  // Connected, over, or another one rings.
  if (heard.taken && (heard.ui?.state !== CALL_STATE.RINGING || heard.ui.number !== before?.number)) heard = {...heard, taken: false};
  if (!heard.ui) pageShown = false;
  screens.forEach(changed => changed());
}

let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  const hear = <K extends keyof Heard>(event: string, key: K, value: (v: Heard[K] | null) => Heard[K]) =>
    onNative<Heard[K]>(event, v => {
      told[key]++;
      note(key, value(v));
    });
  hear('callState', 'ui', v => v);
  hear('callAudio', 'audio', v => v);
  hear('callEnded', 'ended', v => v);
  hear('recording', 'recording', v => {
    recordingBegan = v === true ? Date.now() : 0;
    return v === true;
  });
}

/** Asks for one of them. An event that came meanwhile is newer than the answer. */
async function ask<K extends keyof Heard>(key: K, question: () => Promise<Heard[K]>) {
  const before = told[key];
  try {
    const value = await question();
    if (told[key] === before) note(key, value);
  } catch (e) {
    quiet(e);
  }
}

const subscribe = (changed: () => void) => {
  listen();
  screens.add(changed);
  return () => void screens.delete(changed);
};
const now = () => heard;

/** So long an answer may take to connect, as in a poor network, before it can be given once more. */
const CONNECTS_MS = 15_000;
let waits: ReturnType<typeof setTimeout> | undefined;

/** Answers the call that rings. */
export async function answerCall() {
  clearTimeout(waits);
  waits = setTimeout(() => note('taken', false), CONNECTS_MS);
  note('taken', true);
  try {
    await Native.answer();
  } catch (e) {
    note('taken', false);
    throw e;
  }
}

/** Whether a call goes on or rings, by what was heard last. */
export const callIsOn = () => {
  listen();
  return heard.ui !== null;
};

/**
 * Whether the call's page lies over everything else, or is about to. What is under it asks the phone for nothing then that may
 * take long: the whole app waits for the answer, "Answer" and "End" as well.
 */
export const callCovers = () => {
  listen();
  return heard.ui?.state === CALL_STATE.RINGING || front() === 'incall';
};

/** Live call / audio / ended / recording state mirrored from the native CallManager. `sure`: the phone has answered since this screen is there. */
export function useCallState() {
  const state = useSyncExternalStore(subscribe, now);
  const [sure, setSure] = useState(false);

  useEffect(() => {
    let alive = true;
    ask('audio', Native.callAudio);
    ask('recording', Native.isRecording);
    Promise.all([ask('ui', Native.callState), ask('ended', Native.ended)]).then(() => alive && setSure(true));
    return () => {
      alive = false;
    };
  }, []);

  return {...state, sure};
}

/**
 * Takes the call screen away, but never from a call. The order waits in line and may be carried out a second or more later, when
 * a new call is on that screen: then it is opened again.
 */
export async function closeCallScreen() {
  const call = () => Native.callState().catch(() => null);
  if (await call()) return;
  await Native.closeInCall().catch(quiet);
  if (await call()) await Native.openInCall().catch(quiet);
}
