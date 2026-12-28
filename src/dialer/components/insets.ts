import {StatusBar} from 'react-native';

/** Status-bar height: screens draw edge to edge behind a transparent status bar. */
export const topInset = () => StatusBar.currentHeight ?? 24;
