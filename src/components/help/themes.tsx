import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { COLORS } from '../../lockscreen/config';
import { tonesOf } from '../../wallpaper/tones';
import { rereadLock, useLock } from '../../lockscreen/useLock';
import { themed } from '../../pixel/md';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { applyTheme, isWorn, THEME_IDS, themeBefore, THEMES, undoTheme } from '../../settings/themes';
import { Small } from '../../wallpaper/Picture';
import { wallpaperById } from '../../wallpaper/wallpapers';
import { HomeMini } from './minis';
import { ACCENT, Card, CARD, Footer, INK, Row, TINTS } from './ui';

/** Settings → Themes: one tap changes the home screen and the lock screen together. */
export function ThemeSettings() {
  const { settings, update } = useLauncherSettings();
  const [lock] = useLock();
  const { width, height } = useWindowDimensions();
  const [canUndo, setCanUndo] = useState(() => !!themeBefore());
  // Two cards side by side on the page, and in each the two screens side by side.
  const wide = (((width - 32) * 0.48 - 24 - 8) / 2) | 0;
  const scale = wide / width;
  return (
    <>
      <View style={styles.grid}>
        {THEME_IDS.map((id) => {
          const pack = THEMES[id];
          const on = isWorn(id, settings, lock);
          const picture = wallpaperById(pack.wallpaper)!;
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={`${pack.name} theme`}
              accessibilityState={{ selected: on }}
              onPress={() => {
                if (on) return;
                applyTheme(id, settings, update);
                rereadLock();
                setCanUndo(true);
              }}
              style={[styles.cell, on && styles.on]}
            >
              <View style={styles.pair}>
                <View style={{ borderRadius: 44 * scale, overflow: 'hidden' }}>
                  <Small of={picture} width={wide} height={height * scale} />
                  <Text style={[styles.time, { color: pack.color === 'wallpaper' ? tonesOf(picture.hues[0] ?? null)[0] : COLORS.find((c) => c.id === pack.color)!.colors[0] }]}>9:41</Text>
                </View>
                <HomeMini picture={picture} photo="" scale={scale} shape={pack.iconShape} />
              </View>
              <View style={styles.foot}>
                <Text style={styles.name}>{pack.name}</Text>
                {on && <Ionicons name="checkmark-circle" size={20} color={ACCENT} />}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Footer>One tap changes the wallpaper and the clock on both screens.</Footer>
      {canUndo && (
        <Card icons>
          <Row
            title="Undo theme"
            subtitle="Back to how it was before"
            icon="arrow-undo"
            tint={TINTS.grey}
            onPress={() => {
              undoTheme(update);
              rereadLock();
              setCanUndo(false);
            }}
          />
        </Card>
      )}
    </>
  );
}

const styles = themed(() => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 },
  cell: { width: '48%', borderRadius: 26, padding: 9.5, borderWidth: 2.5, borderColor: CARD, backgroundColor: CARD },
  on: { borderColor: ACCENT },
  pair: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  time: { position: 'absolute', left: 0, right: 0, top: 16, textAlign: 'center', fontSize: 19, fontWeight: '600' },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 34, marginTop: 6 },
  name: { color: INK, fontSize: 16, fontWeight: '600' },
}));
