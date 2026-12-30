import { StyleSheet } from 'react-native';

import { ink, md, themed } from '../pixel/md';
import { radius, space, touch, type } from './tokens';

/**
 * The parts every menu, dialog and list shares, in the phone's own colours (light or dark): the card they sit on, their
 * rows, texts and buttons. A component that uses them redraws on a scheme change through useLightScheme.
 */
export const ui = themed(() => ({
  scrim: { backgroundColor: 'rgba(16,8,14,0.36)' },
  /** A menu or dialog. */
  dialog: { backgroundColor: md.surfaceContainerHigh, borderRadius: radius.large, overflow: 'hidden' },
  /** A group of rows, or one item of a list, on a page or in a dialog. */
  card: { backgroundColor: md.surfaceContainer, borderRadius: radius.large, overflow: 'hidden' },
  field: { color: ink.text, ...type.item, fontWeight: '400', backgroundColor: ink.a(0.08), borderRadius: radius.small, paddingHorizontal: space.lg, paddingVertical: space.md },

  largeTitle: { color: ink.text, ...type.largeTitle },
  pageTitle: { color: ink.text, ...type.pageTitle },
  title: { color: ink.text, ...type.title },
  item: { color: ink.text, ...type.item },
  body: { color: ink.muted, ...type.body },
  label: { color: ink.muted, ...type.label },

  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch.min, paddingHorizontal: space.lg },
  pressed: { backgroundColor: ink.a(0.1) },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: ink.a(0.08) },

  button: { minHeight: touch.min, paddingHorizontal: space.xxl, borderRadius: radius.pill, flexDirection: 'row', gap: space.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: ink.pick('#2C2A31', '#FFFFFF') },
  buttonText: { color: ink.pick('#FFFFFF', '#000000'), ...type.button },
  /** The other choice next to a main button. */
  quietButton: { backgroundColor: ink.pick('#FFFFFF', 'rgba(255,255,255,0.14)'), boxShadow: '0px 2px 8px rgba(0,0,0,0.08)' },
  quietButtonText: { color: ink.text },
  link: { color: ink.text, ...type.button },

  segmented: { flexDirection: 'row', borderRadius: radius.pill, padding: 3, backgroundColor: ink.a(0.1) },
  segment: { flex: 1, height: 46, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: ink.pick('#FFFFFF', '#636366'), boxShadow: '0px 4px 14px rgba(0,0,0,0.1)' },
  segmentOff: { opacity: 0.38 },
  segmentText: { color: ink.text, ...type.button },
  segmentTextOn: { color: ink.text, fontWeight: '600' },
}));

/** Colours that carry a meaning, dark enough to read on light surfaces and light enough on dark ones. */
export const signal = {
  get warn() {
    return ink.pick('#8A4B00', '#FFB95C');
  },
  get danger() {
    return ink.pick('#B3261E', '#FF8A80');
  },
};
