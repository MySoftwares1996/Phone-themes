import { useEffect, type ComponentProps } from 'react';
import { Modal } from 'react-native';

let open = 0;

/**
 * Whether a pop-up is in front. To React it is a child of the screen it was opened from, so a drag on it is offered to
 * that screen too: whatever is swiped there asks here first, or it moves behind the pop-up.
 */
export const popupOpen = () => open > 0;

/** A pop-up in a window of its own, over everything else. */
export function Popup({ visible = true, ...rest }: ComponentProps<typeof Modal>) {
  useEffect(() => {
    if (!visible) return;
    open += 1;
    return () => {
      open -= 1;
    };
  }, [visible]);
  return <Modal transparent statusBarTranslucent visible={visible} {...rest} />;
}
