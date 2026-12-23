/** An in-memory stand-in for the launcher's native module: settings are a plain map. */
export function fakeLauncherKit() {
  const store = new Map<string, string>();
  return {
    store,
    kit: {
      addListener: () => ({ remove: () => {} }),
      getSetting: (k: string) => store.get(k) ?? null,
      setSetting: (k: string, v: string) => void store.set(k, v),
    },
  };
}

/** One shared fake per test file (Jest loads it before the code under test, so the mock can reach it). */
export const shared = fakeLauncherKit();
