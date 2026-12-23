import { createElement, useContext, type ComponentType } from 'react';
import { Platform, type TextStyle } from 'react-native';

import { noted } from '../support/errorLog';

/**
 * React Native draws text with no font chosen in the phone's default typeface. On some phones (an Oppo with ColorOS,
 * in a screen recording of this app) that default came out as a serif face in every label, the keypad and the
 * widgets, while text drawn with a named family (the native status row) stayed sans. So every text names the
 * system's own sans family, unless a screen picks another (the lock-screen clock fonts, the monospace report).
 */
export const SANS: TextStyle = { fontFamily: 'sans-serif' };

// eslint-disable-next-line @typescript-eslint/no-require-imports
const TextAncestorContext: React.Context<boolean | null> = require('react-native/Libraries/Text/TextAncestorContext').default;

type WithStyle = { style?: unknown };

/**
 * `Base` drawing `family` first, so a style that sets its own fontFamily still wins. Text inside another Text keeps
 * what it inherits from its parent (so a serif lock-screen clock with a nested piece stays serif).
 */
export function withDefaultFont<P extends WithStyle>(Base: ComponentType<P>, family: TextStyle = SANS, inherits = true): ComponentType<P> {
  const Wrapped = (props: P) => {
    const nested = useContext(TextAncestorContext);
    if (inherits && nested) return createElement(Base, props);
    return createElement(Base, { ...props, style: [family, props.style] });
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

let installed = false;

/** Call once, before anything is drawn (index.ts). Android only; does nothing twice. */
export function installSystemFont() {
  if (installed || Platform.OS !== 'android') return;
  installed = true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const text = require('react-native/Libraries/Text/Text');
    text.default = withDefaultFont(text.default);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const input = require('react-native/Libraries/Components/TextInput/TextInput');
    input.default = withDefaultFont(input.default, SANS, false);
  } catch (e) {
    noted('systemFont')(e);
  }
}
