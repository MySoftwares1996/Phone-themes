import {Native} from './native';

/** Notes in the activity log when the JavaScript side was too busy to react (a tap would feel delayed). */
export function watchJsStalls(): () => void {
  let last = Date.now();
  let lastLogged = 0;
  const id = setInterval(() => {
    const now = Date.now();
    const late = now - last - 200;
    last = now;
    if (late > 350 && now - lastLogged > 2000) {
      lastLogged = now;
      Native.log('perf', `app code was busy for ${late}ms`);
    }
  }, 200);
  return () => clearInterval(id);
}
