// The app starts a few timers for good (whether the phone is saving battery, each half minute). In a test they would
// keep Jest waiting, and then run after everything they need has been cleared away.
const started: ReturnType<typeof setInterval>[] = [];
const real = global.setInterval;
global.setInterval = ((...args: Parameters<typeof setInterval>) => {
  const timer = real(...args);
  started.push(timer);
  return timer;
}) as typeof setInterval;
afterAll(() => started.forEach((timer) => clearInterval(timer)));
