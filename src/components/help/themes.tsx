import { LinearGradient } from 'expo-linear-gradient';
import { themed } from '../../pixel/md';
import { useState } from 'react';
import { Platform, ToastAndroid, View } from 'react-native';

import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { COLORS, WALLPAPERS } from '../../lockscreen/config';
import { CORNER } from '../../settings/homeOptions';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { applyTheme, THEME_IDS, themeBefore, THEMES, undoTheme } from '../../settings/themes';
import { canUsePhoto, pickWallpaper } from '../../photoWallpaper';
import { noted } from '../../support/errorLog';
import { Toggle } from '../Toggle';
import { Card, DIM, Heading, INK, LIFT, Row, CARD } from './ui';

/** One's own photo behind the home screen: choose it, change it, take it away. */
export function HomePhoto() {
  const { settings, update } = useLauncherSettings();
  if (!canUsePhoto() && !settings.photo) return null;
  const choosePhoto = () => {
    pickWallpaper(settings.photo)
      .then((photo) => photo && update({ photo }))
      .catch((e) => {
        noted('photo wallpaper')(e);
        if (Platform.OS === 'android') ToastAndroid.show('Could not use that photo', ToastAndroid.SHORT);
      });
  };
  return (
    <Card>
      {canUsePhoto() && <Row title="Home screen photo" subtitle={settings.photo ? 'Tap to choose another photo' : 'Choose from your gallery'} onPress={choosePhoto} chevron />}
      {!!settings.photo && <Row title="Remove photo" onPress={() => update({ photo: '' })} />}
    </Card>
  );
}

/** Settings → Themes: one tap changes the home screen, the lock screen and the icons together. */
export function ThemeSettings() {
  const { settings, update } = useLauncherSettings();
  const [canUndo, setCanUndo] = useState(() => !!themeBefore());
  return (
    <>
      <Heading>Themes</Heading>
      <View style={styles.grid}>
        {THEME_IDS.map((id) => {
          const pack = THEMES[id];
          const on = settings.theme === id;
          const scene = WALLPAPERS.find((w) => w.id === pack.lock.wallpaper)?.colors ?? pack.home;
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
              {/* The lock screen and the home screen, side by side. */}
              <View style={styles.pair}>
                <LinearGradient colors={scene} style={styles.phone}>
                  <Text style={[styles.time, { color: COLORS.find((c) => c.id === pack.lock.color)!.colors[0] }]}>8:30</Text>
                </LinearGradient>
                <LinearGradient colors={pack.home} style={[styles.phone, styles.home]}>
                  {[0, 1, 2, 3].map((i) => (
                    <View key={i} style={[styles.icon, { borderRadius: 14 * CORNER[pack.iconShape] }]} />
                  ))}
                </LinearGradient>
              </View>
              <Text style={styles.name}>{on ? `${pack.name} ✓` : pack.name}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.note}>A theme replaces the lock screen’s clock style and background. Turning the lock screen on or off stays with you.</Text>
      {canUndo && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            undoTheme(update);
            setCanUndo(false);
          }}
          style={styles.undo}
        >
          <Text style={styles.name}>Undo theme</Text>
        </Pressable>
      )}
      <Heading>Background</Heading>
      <HomePhoto />
      <Card>
        <Row
          title="Day and night"
          subtitle="The colours change through the day"
          right={<Toggle label="Day and night" value={settings.dayNight} onValueChange={(dayNight) => update({ dayNight })} />}
        />
        <Row
          title="Festival looks"
          subtitle="Special colours and a greeting on festival days"
          right={<Toggle label="Festival looks" value={settings.festivals} onValueChange={(festivals) => update({ festivals })} />}
        />
      </Card>
    </>
  );
}

const styles = themed(() => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  cell: { width: '48%', borderRadius: 20, padding: 10, borderWidth: 2, borderColor: 'transparent', backgroundColor: CARD },
  on: { borderColor: INK },
  pair: { flexDirection: 'row', gap: 6 },
  phone: { flex: 1, height: 116, borderRadius: 12, alignItems: 'center', paddingTop: 22 },
  time: { fontSize: 20 },
  home: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignContent: 'flex-end', gap: 6, paddingTop: 0, paddingBottom: 14 },
  icon: { width: 14, height: 14, backgroundColor: 'rgba(255,255,255,0.85)' },
  name: { color: INK, fontSize: 14, fontWeight: '700', textAlign: 'center', marginTop: 8 },
  note: { color: DIM, fontSize: 12, marginTop: 14, marginHorizontal: 4 },
  undo: { alignSelf: 'stretch', minHeight: 50, alignItems: 'center', justifyContent: 'center', paddingBottom: 8, marginTop: 12, borderRadius: 25, backgroundColor: CARD, boxShadow: LIFT },
}));
