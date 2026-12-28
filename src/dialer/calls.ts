import {useEffect, useState} from 'react';
import {AudioState, CallUi, EndedCall, Native, onNative, quiet} from './native';

/** When this recording began. Kept outside the screens, which Android may draw afresh during a call. */
let recordingBegan = 0;
export const recordingSince = () => (recordingBegan ||= Date.now());

/** Live call / audio / ended / recording state mirrored from the native CallManager. */
export function useCallState() {
  const [ui, setUi] = useState<CallUi | null>(null);
  const [audio, setAudio] = useState<AudioState | null>(null);
  const [ended, setEnded] = useState<EndedCall | null>(null);
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    let alive = true;
    // A live event always wins over the initial read, which may answer after a newer event arrived.
    const live = {ui: false, audio: false, ended: false, rec: false};
    const offs = [
      onNative<CallUi>('callState', v => {
        live.ui = true;
        setUi(v);
      }),
      onNative<AudioState>('callAudio', v => { live.audio = true; setAudio(v); }),
      onNative<EndedCall>('callEnded', v => { live.ended = true; setEnded(v); }),
      onNative<boolean>('recording', v => {
        live.rec = true;
        recordingBegan = v === true ? Date.now() : 0;
        setRecording(v === true);
      }),
    ];
    Native.callState().then(v => alive && !live.ui && setUi(v)).catch(quiet);
    Native.callAudio().then(v => alive && !live.audio && setAudio(v)).catch(quiet);
    Native.ended().then(v => alive && !live.ended && setEnded(v)).catch(quiet);
    Native.isRecording().then(v => alive && !live.rec && setRecording(v)).catch(quiet);
    return () => {
      alive = false;
      offs.forEach(o => o());
    };
  }, []);

  return {ui, audio, ended, recording};
}
