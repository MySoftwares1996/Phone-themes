/** Whether the finger is on a stack of widgets: a swipe up or down there turns it, and is none of the home screen's. */
let held = false;
export const holdStack = (on: boolean) => void (held = on);
export const stackHeld = () => held;
