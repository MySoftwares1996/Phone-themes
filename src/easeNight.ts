import { controlCenter } from './controlcenter/native';
import { readNight, saveNight } from './night';
import { readKept, setKept } from './settings/kept';

const DONE = 'nightEased';

/**
 * Once: Extra dim no longer comes by itself. In a dark room it lay over a screen the auto brightness had made dark already, and
 * hardly anything could be read (the owner, 31 Dec). Whoever switches it on again after this keeps it.
 */
export function easeNight() {
  if (readKept(DONE)) return;
  setKept(DONE, 'yes');
  setKept('extraDimAuto', 'off');
  const night = readNight();
  if (night.dim) saveNight({ ...night, dim: false });
  if (controlCenter?.getState().extraDim) controlCenter.set('extraDim', 0);
}
