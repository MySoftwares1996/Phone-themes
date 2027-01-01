import { createContext, createElement, useContext, useSyncExternalStore, type ComponentType } from 'react';
import { Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps, type TextStyle } from 'react-native';

/**
 * React Native draws text with no font chosen in the phone's default typeface. On some phones (an Oppo with ColorOS,
 * in a screen recording of this app) that default came out as a serif face in every label, the keypad and the
 * widgets, while text drawn with a named family stayed sans. So every text names the
 * system's own sans family, unless a screen picks another (the lock-screen clock fonts, the monospace report).
 */
export const SANS: TextStyle = { fontFamily: 'sans-serif' };

/** The fonts a person can choose, all of them ones Android has itself. */
const FAMILIES = { phone: 'sans-serif', narrow: 'sans-serif-condensed', classic: 'serif', typewriter: 'monospace', casual: 'casual' } as const;

let appFont: TextStyle = SANS;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** The font for all the app's text from now on. */
export function setAppFont(choice: keyof typeof FAMILIES) {
  const next = choice === 'phone' ? SANS : { fontFamily: FAMILIES[choice] };
  if (next.fontFamily === appFont.fontFamily) return;
  appFont = next;
  listeners.forEach((l) => l());
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const TextAncestorContext: React.Context<boolean | null> = require('react-native/Libraries/Text/TextAncestorContext').default;

/** Around fixed-size places (a widget, the lock screen): how far the phone's large-text setting may grow the words. */
export const TextCap = createContext<number | undefined>(undefined);
export const CARD_TEXT_CAP = 1.15;
/** Around words that lie on clear glass over the wallpaper: a soft shade under them, so that they stay readable on a bright line. */
export const TextShade = createContext<TextStyle | undefined>(undefined);
export const ON_GLASS: TextStyle = { textShadowColor: 'rgba(0,0,0,0.62)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 };

type WithStyle = { style?: unknown };

/**
 * `Base` drawing `family` first, so a style that sets its own fontFamily still wins. Text inside another Text keeps
 * what it inherits from its parent (so a serif lock-screen clock with a nested piece stays serif).
 */
export function withDefaultFont<P extends WithStyle>(Base: ComponentType<P>, family: TextStyle = SANS, inherits = true): ComponentType<P> {
  const Wrapped = (props: P) => {
    const nested = useContext(TextAncestorContext);
    const chosen = useSyncExternalStore(subscribe, () => appFont);
    const cap = useContext(TextCap);
    const shade = useContext(TextShade);
    if (inherits && nested) return createElement(Base, props);
    const capped = cap ? { maxFontSizeMultiplier: cap } : null;
    return createElement(Base, { ...capped, ...props, style: shade ? [family === SANS ? chosen : family, shade, props.style] : [family === SANS ? chosen : family, props.style] });
  };
  Wrapped.displayName = `SansDefault(${(Base as { displayName?: string }).displayName ?? 'Text'})`;
  // Keep static helpers (TextInput.State), but none of React's own markers of a wrapped component.
  for (const key of Object.keys(Base)) {
    if (!['$$typeof', 'render', 'displayName', 'compare', 'type', 'defaultProps'].includes(key)) {
      (Wrapped as unknown as Record<string, unknown>)[key] = (Base as unknown as Record<string, unknown>)[key];
    }
  }
  return Wrapped as unknown as ComponentType<P>;
}

/**
 * The app's Text and TextInput: import these, never React Native's own. (Replacing React Native's own at start-up
 * does not work in a release build: its exports cannot be assigned to.)
 */
export const Text = withDefaultFont(RNText as unknown as ComponentType<TextProps>);
export const TextInput = withDefaultFont(RNTextInput as unknown as ComponentType<TextInputProps>, SANS, false) as unknown as typeof RNTextInput;
