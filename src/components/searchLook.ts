import { StyleSheet } from 'react-native';

import { space, touch, type } from '../design/tokens';

/** What everything found in Search looks like: a card of frosted glass, with rows in it. */
export const found = StyleSheet.create({
  card: { backgroundColor: 'rgba(255,255,255,0.13)', borderRadius: 32, boxShadow: 'inset 0px 2px 3px -1.5px rgba(255,255,255,0.26)', padding: space.md, gap: space.sm },
  heading: { ...type.button, fontSize: 13, color: 'rgba(255,255,255,0.7)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch.min },
  next: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)', paddingTop: space.sm },
  words: { flex: 1 },
  name: { ...type.body, color: '#FFFFFF', fontWeight: '600' },
  about: { color: 'rgba(255,255,255,0.7)', fontSize: 13.5, marginTop: 1 },
  pressed: { opacity: 0.6 },
});
