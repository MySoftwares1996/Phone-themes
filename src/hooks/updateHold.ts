/** While something holds it, a downloaded update waits: reloading would wipe the lock screen or unsaved edits. */
let holds = 0;

export const isReloadHeld = () => holds > 0;

/** Returns the release, so it can be an effect's clean-up: `useEffect(() => holdReload(), [])`. */
export function holdReload() {
  holds++;
  let held = true;
  return () => {
    if (held) holds--;
    held = false;
  };
}
