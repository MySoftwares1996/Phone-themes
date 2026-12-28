import {AppState} from 'react-native';
import {Native} from './native';

/** Notes in the activity log when the JavaScript side was too busy to react (a tap would feel delayed). */
export function watchJsStalls(): () => void {
  let last = Date.now();
  let lastLogged = 0;
  // Timers stop while the app is away: that wait is not a freeze.
  const sub = AppState.addEventListener('change', () => {
    last = Date.now();
  });
  const id = setInterval(() => {
    const now = Date.now();
    const late = now - last - 200;
    last = now;
    if (AppState.currentState !== 'background' && late > 350 && now - lastLogged > 2000) {
      lastLogged = now;
      Native.log('perf', `app code was busy for ${late}ms`);
    }
  }, 200);
  return () => {
    clearInterval(id);
    sub.remove();
  };
}
