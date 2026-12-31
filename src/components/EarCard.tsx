import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type InstalledApp } from '../../modules/launcher-kit';
import { useComing } from '../design/Comes';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { useEarphones, type Earphones } from '../earphones';
import { CORNER } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { lastMusic, useNowPlaying } from '../widgets/useWidgetData';
import { IconImage, openApp, useAppIcon } from './InstalledAppIcon';

const MUSIC = /spotify|gaana|saavn|wynk|youtube\.music|resso|hungama|\.music\b|music\./i;

function Icon({ packageName }: { packageName: string }) {
  const corner = CORNER[useLauncherSettings().settings.iconShape];
  const uri = useAppIcon(packageName, corner);
  return uri ? <IconImage uri={uri} size={48} corner={corner} /> : <View style={styles.icon} />;
}

/** The song that plays or played last, else the phone's music app. */
function Song({ apps, active, onOpened }: { apps: InstalledApp[]; active: boolean; onOpened: () => void }) {
  const { playing, control } = useNowPlaying(active);
  const last = lastMusic();
  const app = apps.find((a) => a.packageName === (playing?.packageName ?? last?.packageName)) ?? apps.find((a) => MUSIC.test(a.packageName));
  if (!app) return null;
  const known = playing?.packageName === app.packageName || last?.packageName === app.packageName;
  const title = (known && (playing?.title || last?.title)) || app.label;
  const on = !!playing?.playing;
  const play = () => {
    if (on) return control('pause');
    if (playing) return control('play');
    // The player is closed: its app is opened instead.
    openApp(app.packageName, { onOpened });
  };
  return (
    <View style={styles.song}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${app.label}`} onPress={() => openApp(app.packageName, { onOpened })} style={styles.open}>
        <Icon packageName={app.packageName} />
        <View style={styles.words}>
          <Text numberOfLines={1} style={styles.title}>{title}</Text>
          <Text numberOfLines={1} style={styles.note}>{on ? playing?.artist || app.label : known ? 'Go on playing' : 'Play music'}</Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={on ? 'Pause' : 'Play'} onPress={play} style={styles.play}>
        <Ionicons name={on ? 'pause' : 'play'} size={24} color="#1B1A20" style={!on && styles.nudge} />
      </Pressable>
    </View>
  );
}

/** Earphones were just connected: which, their battery, and the music one tap away. It goes by itself after a while. */
export function EarCard({ active, apps }: { active: boolean; apps: InstalledApp[] }) {
  const { bottom } = useSafeAreaInsets();
  const { here, hide } = useEarphones(active);
  const coming = useComing(!!here);
  // On its way out it still says what it said.
  const [shown, setShown] = useState<Earphones | null>(here);
  if (here && here !== shown) setShown(here);
  if (!coming.here || !shown) return null;
  const { value } = coming;
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      pointerEvents={here ? 'auto' : 'none'}
      style={[
        styles.card,
        { bottom: bottom + 14 },
        { opacity: value.interpolate({ inputRange: [0, 0.6], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [90, 0] }) }] },
      ]}
    >
      <View style={styles.top}>
        <View style={styles.sign}>
          <Ionicons name="headset" size={26} color="#FFFFFF" />
        </View>
        <View style={styles.words}>
          <Text numberOfLines={1} style={styles.name}>{shown.name}</Text>
          <Text numberOfLines={1} style={styles.note}>{shown.battery === null ? 'Connected' : `Connected · ${shown.battery}% battery`}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={hide} style={styles.close}>
          <Ionicons name="close" size={18} color="#FFFFFF" />
        </Pressable>
      </View>
      {!!LauncherKit && <Song apps={apps} active={!!here} onOpened={hide} />}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute', left: 14, right: 14, maxWidth: 520, alignSelf: 'center', borderRadius: 34, padding: 16, gap: 14, backgroundColor: 'rgba(38,26,32,0.97)',
    boxShadow: '0px 14px 40px rgba(0,0,0,0.45), inset 0px 1.5px 2px -1px rgba(255,255,255,0.4)',
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sign: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#0A6FE8', alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
  name: { color: '#FFFFFF', fontSize: 19, fontWeight: '700' },
  note: { color: 'rgba(255,255,255,0.7)', fontSize: 14.5, marginTop: 1 },
  close: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  song: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 26, padding: 12, backgroundColor: 'rgba(255,255,255,0.1)' },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 48, height: 48 },
  title: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  play: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  nudge: { marginLeft: 3 },
});
