import { Dimensions, type GestureResponderEvent } from 'react-native';

/** A touch longer ago than this (ms) has nothing to do with what opens now. Holding an app's icon takes a third of a second. */
const JUST_NOW = 1500;

let last: { x: number; y: number; at: number } | null = null;

/** Put on the outermost view of a screen: `onTouchStart={noteTouch}`. */
export const noteTouch = (e: GestureResponderEvent) => {
  last = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, at: Date.now() };
};

/** How far from the middle of the screen the finger has just been, in dp; the middle itself when it was not a finger. */
export function fingerAway(): { x: number; y: number } {
  if (!last || Date.now() - last.at > JUST_NOW) return { x: 0, y: 0 };
  const { width, height } = Dimensions.get('window');
  return { x: last.x - width / 2, y: last.y - height / 2 };
}
