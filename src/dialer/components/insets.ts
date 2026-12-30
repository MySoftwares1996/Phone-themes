import {useSafeAreaInsets} from 'react-native-safe-area-context';

/**
 * The room the status bar takes at the top, Android's or the launcher's own (SafeArea in root.tsx). Asked for only once, as
 * StatusBar.currentHeight is, it was 0 whenever the app had been started without a screen: the titles lay under the clock.
 */
export const useTopInset = () => useSafeAreaInsets().top;
