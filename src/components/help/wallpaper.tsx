import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { Mini } from '../../lockscreen/LockEditor';
import { useLock } from '../../lockscreen/useLock';
import { LauncherKit } from '../../../modules/launcher-kit';
import { feel } from '../../design/feel';
import { canUsePhoto, type Where } from '../../photoWallpaper';
import { themed } from '../../pixel/md';
import { backdropOf } from '../../scenery';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { hang, hangPhoto } from '../../wallpaper/choose';
import { CHOICES, nameOf, Tile } from '../../wallpaper/tiles';
import { Segments } from '../Segments';
import { HomeMini } from './minis';
import { ACCENT, Card, DIM, Heading, INK, SwitchRow, TINTS } from './ui';

const WHERE = ['both', 'home', 'lock'] as const;
const WHERE_NAMES: Record<Where, string> = { both: 'Both', home: 'Home', lock: 'Lock' };
const SCALE = 0.3;
/** The room between two pictures. */
const GAP = 8;
/** What the ring round the one in use takes on each side: its line, and the room inside it. */
const RING = 5;

/** As many pictures side by side as fit, four at least: all of them are on the page, none past its edge. */
export function gridOf(width: number) {
  const across = Math.max(4, Math.floor(width / 100));
  const cell = Math.floor((width - 32 - GAP * (across - 1)) / across);
  const wide = cell - RING * 2;
  return { cell, tile: { width: wide, height: Math.round(wide * 1.8) } };
}

/** Settings → Wallpaper: how both screens look now, and a tap on a picture to change them. */
export function WallpaperSettings() {
  const { settings, update } = useLauncherSettings();
  const [lock] = useLock();
  const hasLock = !!LauncherKit?.supportsLockScreen?.();
  const [where, setWhere] = useState<Where>(hasLock ? 'both' : 'home');
  const [now] = useState(() => new Date());
  const { cell, tile } = gridOf(useWindowDimensions().width);
  const home = backdropOf(settings, now);
  const homeChoice = home.photo ? 'photo' : settings.wallpaper || home.picture.id;
  const lockChoice = lock.wallpaper === 'same' ? homeChoice : lock.wallpaper;
  // A ring marks what the screen being changed shows now; with both, only what is on both.
  const inUse = where === 'lock' ? lockChoice : where === 'home' || homeChoice === lockChoice ? homeChoice : '';
  const pick = (choice: string) => {
    feel('tap');
    hang(choice, where, update);
  };
  const photo = where === 'lock' ? lock.photo : settings.photo;
  return (
    <>
      <View style={styles.pair}>
        {hasLock && (
          <View style={[styles.one, where === 'home' && styles.aside]}>
            <Mini lock={lock} scale={SCALE} />
            <Text style={styles.caption}>Lock screen</Text>
          </View>
        )}
        <View style={[styles.one, where === 'lock' && styles.aside]}>
          <HomeMini {...home} scale={SCALE} shape={settings.iconShape} />
          <Text style={styles.caption}>Home screen</Text>
        </View>
      </View>
      {hasLock && <Segments label="Change" options={WHERE} value={where} name={(w) => WHERE_NAMES[w]} onChange={setWhere} />}
      {canUsePhoto() && (
        <Card>
          <View style={styles.photo}>
            <Pressable accessibilityRole="button" accessibilityLabel="Your photo" accessibilityState={{ selected: inUse === 'photo' }} onPress={() => hangPhoto(where, settings.photo, update)} style={styles.photoRow}>
              <View style={[styles.ring, styles.photoRing, inUse === 'photo' && styles.on]}>
                <View style={styles.photoTile}>
                  <Tile id="photo" photo={photo} width={52} height={52} />
                </View>
              </View>
              <Text style={styles.photoName}>Choose your own photo</Text>
            </Pressable>
          </View>
        </Card>
      )}
      <View style={styles.all}>
        <Heading>All wallpapers</Heading>
        <View style={styles.grid}>
          {CHOICES.map((id) => (
            <Pressable key={id} accessibilityRole="button" accessibilityLabel={`${nameOf(id)} wallpaper`} accessibilityState={{ selected: inUse === id }} onPress={() => pick(id)} style={[styles.cell, { width: cell }]}>
              <View style={[styles.ring, inUse === id && styles.on]}>
                <View style={styles.tile}>
                  <Tile id={id} {...tile} />
                </View>
              </View>
              <Text numberOfLines={2} style={[styles.name, inUse === id && styles.nameOn]}>{nameOf(id)}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Card icons>
        {!!LauncherKit?.setPhoneWallpaper && (
          <SwitchRow title="Also the phone’s wallpaper" subtitle="Seen on the way home. May change the phone’s colours" icon="phone-portrait" tint={TINTS.blue} value={settings.phoneWallpaper} onValueChange={(phoneWallpaper) => update({ phoneWallpaper })} />
        )}
        <SwitchRow title="Festival looks" subtitle="A greeting and wallpaper on festival days" icon="sparkles" tint={TINTS.purple} value={settings.festivals} onValueChange={(festivals) => update({ festivals })} />
      </Card>
    </>
  );
}

const styles = themed(() => ({
  pair: { flexDirection: 'row', justifyContent: 'center', gap: 22, paddingTop: 4 },
  one: { alignItems: 'center', gap: 10 },
  // The one that stays as it is steps back.
  aside: { opacity: 0.35 },
  caption: { color: DIM, fontSize: 14, fontWeight: '600' },
  all: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: 14 },
  cell: { alignItems: 'center', gap: 5 },
  ring: { padding: RING - 2.5, borderRadius: 21, borderWidth: 2.5, borderColor: 'transparent' },
  on: { borderColor: ACCENT },
  tile: { borderRadius: 16, overflow: 'hidden' },
  name: { color: DIM, fontSize: 13, lineHeight: 16, textAlign: 'center' },
  nameOn: { color: INK, fontWeight: '700' },
  photo: { marginHorizontal: -8 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  photoRing: { borderRadius: 20 },
  photoTile: { borderRadius: 14, overflow: 'hidden' },
  photoName: { flex: 1, color: INK, fontSize: 17, fontWeight: '500' },
}));
