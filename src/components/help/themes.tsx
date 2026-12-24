import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '../../design/systemFont';
import { CORNER } from '../../settings/homeOptions';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { applyTheme, THEME_IDS, themeBefore, THEMES, undoTheme } from '../../settings/themes';
import { ACCENT, INK } from './ui';

/** Settings → Themes: one tap changes the home screen, the App Library and the icons together. */
export function ThemeSettings() {
  const { settings, update } = useLauncherSettings();
  const [canUndo, setCanUndo] = useState(() => !!themeBefore());
  return (
    <>
      <View style={styles.grid}>
        {THEME_IDS.map((id) => {
          const pack = THEMES[id];
          const on = settings.theme === id;
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={`${pack.name} theme`}
              accessibilityState={{ selected: on }}
              onPress={() => {
                if (on) return;
                applyTheme(id, settings, update);
                setCanUndo(true);
              }}
              style={[styles.cell, on && styles.on]}
            >
              <LinearGradient colors={pack.home} style={styles.phone}>
                {[0, 1, 2, 3].map((i) => (
                  <View key={i} style={[styles.icon, { borderRadius: 14 * CORNER[pack.iconShape] }]} />
                ))}
              </LinearGradient>
              <Text style={styles.name}>{on ? `${pack.name} ✓` : pack.name}</Text>
            </Pressable>
          );
        })}
      </View>
      {canUndo && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            undoTheme(update);
            setCanUndo(false);
          }}
          style={styles.undo}
        >
          <Text style={[styles.name, styles.undoText]}>Undo last theme</Text>
        </Pressable>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  cell: { width: '48%', borderRadius: 20, padding: 10, borderWidth: 2, borderColor: 'transparent', backgroundColor: '#FFFFFF' },
  on: { borderColor: ACCENT },
  phone: { height: 116, borderRadius: 12, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 6, paddingBottom: 14 },
  icon: { width: 14, height: 14, backgroundColor: 'rgba(255,255,255,0.85)' },
  name: { color: INK, fontSize: 14, fontWeight: '700', textAlign: 'center', marginTop: 8 },
  undoText: { color: '#FFFFFF' },
  undo: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 8, marginTop: 12, borderRadius: 22, backgroundColor: ACCENT },
});
