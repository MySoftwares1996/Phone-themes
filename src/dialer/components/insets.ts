import {createContext, useContext} from 'react';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

/**
 * The room the status bar takes at the top, Android's or the launcher's own (SafeArea in root.tsx). Asked for only once, as
 * StatusBar.currentHeight is, it was 0 whenever the app had been started without a screen: the titles lay under the clock.
 */
export const useTopInset = () => useSafeAreaInsets().top;
/** What the navigation bar, or its line, takes at the foot. */
export const useFoot = () => useSafeAreaInsets().bottom;

/** The room a page leaves free at its top: the status bar, a running call's capsule, and the buttons where they float over it. */
export const TopRoom = createContext(0);
export const useTopRoom = () => useContext(TopRoom);
