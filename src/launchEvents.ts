/** Tells the home screen an app is being opened, so it can play the launch animation. */
const listeners = new Set<() => void>();

export function onAppLaunch(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function emitAppLaunch() {
  listeners.forEach((fn) => fn());
}
