/**
 * Everything the app asks of the phone stands in one line there. All the icons of the home screen and the app drawer at once (after a
 * start) kept it busy for seconds, and a call was answered only when the last of them was drawn: now two are in it at most.
 */
const AT_ONCE = 2;

const waiting: (() => void)[] = [];
/** What is waited for or being read now, by icon and shape: an app that stands in several places is read once. */
const asked = new Map<string, Promise<string>>();
let reading = 0;

function next() {
  if (reading >= AT_ONCE) return;
  const go = waiting.shift();
  if (!go) return;
  reading += 1;
  go();
}

/** `read` once it is its turn, or the answer of the same one that is on its way. */
export function readInLine(key: string, read: () => Promise<string>): Promise<string> {
  const same = asked.get(key);
  if (same) return same;
  const done = () => {
    reading -= 1;
    asked.delete(key);
    next();
  };
  const answer = new Promise<void>((turn) => waiting.push(turn)).then(read).finally(done);
  asked.set(key, answer);
  next();
  return answer;
}
