import { useEffect, useRef, type ComponentProps } from 'react';
import { Modal, type NativeSyntheticEvent } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';

let open = 0;

/**
 * Whether a pop-up is in front. To React it is a child of the screen it was opened from, so a drag on it is offered to
 * that screen too: whatever is swiped there asks here first, or it moves behind the pop-up.
 */
export const popupOpen = () => open > 0;

/** A pop-up in a window of its own, over everything else. Back closes it, and so does the Home button: what lies in a window of its own would stay over the home screen. */
export function Popup({ visible = true, onRequestClose, ...rest }: ComponentProps<typeof Modal>) {
  const close = useRef(onRequestClose);
  useEffect(() => {
    close.current = onRequestClose;
  });
  useEffect(() => {
    if (!visible) return;
    open += 1;
    const home = LauncherKit?.addListener?.('onHomePress', () => close.current?.({} as NativeSyntheticEvent<null>));
    return () => {
      open -= 1;
      home?.remove?.();
    };
  }, [visible]);
  return <Modal transparent statusBarTranslucent visible={visible} onRequestClose={onRequestClose} {...rest} />;
}
