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

// The blur is drawn by the phone: here the glass, and what stands behind it, are plain views.
jest.mock('expo-blur', () => {
  const { View } = jest.requireActual('react-native');
  return { BlurTargetView: View, BlurView: View };
});
