/** An in-memory stand-in for the launcher's native module: settings are a plain map, every call is recorded. */
export function fakeLauncherKit() {
  const store = new Map<string, string>();
  const calls: string[] = [];
  return {
    store,
    calls,
    kit: {
      addListener: () => ({ remove: () => {} }),
      getSetting: (k: string) => store.get(k) ?? null,
      setSetting: (k: string, v: string) => void store.set(k, v),
      finishControlCenter: () => void calls.push('finishControlCenter'),
      finishDialer: () => void calls.push('finishDialer'),
      unlockLockScreen: () => void calls.push('unlockLockScreen'),
    },
  };
}

/** One shared fake per test file (Jest loads it before the code under test, so the mock can reach it). */
export const shared = fakeLauncherKit();
