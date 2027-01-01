import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { Mini } from '../../lockscreen/LockEditor';
import { wallpaperOf } from '../../lockscreen/LockWallpaper';
import { useLock } from '../../lockscreen/useLock';
import { useMinute } from '../../hooks/useMinute';
import { LauncherKit } from '../../../modules/launcher-kit';
import { feel } from '../../design/feel';
import { canUsePhoto, clearTurnPhotos, type Where } from '../../photoWallpaper';
import { themed } from '../../pixel/md';
import { backdropOf } from '../../scenery';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { noted } from '../../support/errorLog';
import { addPhotos, hang, hangAlone, hangApart, hangPhoto, hangSeveral, joinPhoto, keepOne } from '../../wallpaper/choose';
import { CHOICES, nameOf, Tile } from '../../wallpaper/tiles';
import { changeTurns, isPhoto, PACE_NAMES, PACES, useUnlocks, type Turns } from '../../wallpaper/turns';
import { WALLPAPERS } from '../../wallpaper/wallpapers';
import { useWeather } from '../../widgets/useWidgetData';
import { Segments } from '../Segments';
import { askChoice } from './choice';
import { HomeMini } from './minis';
import { KeptSwitch } from './service';
import { ACCENT, Card, DIM, Heading, INK, Row, SwitchRow, TINTS } from './ui';

const WHERE = ['both', 'home', 'lock'] as const;
const WHERE_NAMES: Record<Where, string> = { both: 'Both', home: 'Home', lock: 'Lock' };
const MANY = ['one', 'several'] as const;
const MANY_NAMES = { one: 'One', several: 'Several' };
const PAIR = ['same', 'apart'] as const;
const PAIR_NAMES = { same: 'Same picture', apart: 'Different pictures' };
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
  const now = useMinute();
  // Asked for the place only when it is switched on here.
  const weather = useWeather(false);
  useUnlocks();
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

  const homeMany = settings.wallpaper === 'several';
  const lockMany = lock.wallpaper === 'several' || (lock.wallpaper === 'same' && homeMany);
  const several = where === 'lock' ? lockMany : homeMany && (where === 'home' || lockMany);
  const turns = where === 'lock' && lock.wallpaper !== 'same' ? lock.several : settings.several;
  const { ids } = turns;
  // Both screens take turns: with the same picture at a time, or not. A lock screen with a list of its own differs already.
  const paired = hasLock && homeMany && lockMany && settings.several.ids.length > 1;
  const apart = lock.apart || (lock.wallpaper === 'several' && JSON.stringify(lock.several) !== JSON.stringify(settings.several));
  /** Photos that were taken out while this page is open: still here, to be put back with a tap. */
  const [taken, setTaken] = useState<string[]>([]);
  const photos = [...new Set([...ids.filter(isPhoto), ...taken])];
  useEffect(() => {
    clearTurnPhotos(settings.several.ids).catch(noted('photo wallpaper'));
    // Once, as the page opens: nothing here can be put back any more.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const change = (patch: Partial<Turns>) => hangSeveral(changeTurns(turns, patch, new Date()), where, update);
  const flip = (id: string) => {
    feel('tap');
    if (!ids.includes(id)) return change({ ids: [...ids, id] });
    if (ids.length === 1) return keepOne();
    if (isPhoto(id)) setTaken((t) => [...t, id]);
    change({ ids: ids.filter((i) => i !== id) });
  };
  /** One, or several that begin with the one that is up; and back to one: the one that is up then. */
  const setMany = async (to: (typeof MANY)[number]) => {
    if ((to === 'several') === several) return;
    const up = where === 'lock' ? wallpaperOf(lock, now) : home;
    if (to === 'one') return up.photo ? hangAlone(up.photo, where, settings.photo, update) : hang(up.picture!.id, where, update);
    const id = ids.length ? ids[0] : up.photo ? await joinPhoto(up.photo) : up.picture!.id;
    // Those chosen before take their turns again.
    if (id) hangSeveral(changeTurns({ ...turns, ids: [id] }, { ids: ids.length ? ids : [id] }, new Date()), where, update);
  };
  // A moment passes until they are all there: added to those that are chosen by then.
  const add = useRef<(more: string[]) => void>(undefined);
  useEffect(() => {
    add.current = (more) => change({ ids: [...ids, ...more] });
  });
  const addOwn = async () => {
    const more = await addPhotos();
    if (more.length) add.current?.(more);
  };
  const askPace = () => {
    // Without the launcher's lock screen it does not hear of an unlock.
    const paces = PACES.filter((p) => p !== 'unlock' || p === turns.pace || (hasLock && !!LauncherKit?.isLockServiceOn?.()));
    askChoice({ title: 'Change wallpaper', options: paces.map((p) => ({ name: PACE_NAMES[p] })), at: paces.indexOf(turns.pace), onPick: (i) => change({ pace: paces[i] }) });
  };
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
      <Segments label="Wallpapers" options={MANY} value={several ? 'several' : 'one'} name={(m) => MANY_NAMES[m]} onChange={setMany} />
      {paired && (
        <View style={styles.all}>
          <Heading>Lock and home screen</Heading>
          <Segments label="Lock and home screen" options={PAIR} value={apart ? 'apart' : 'same'} name={(p) => PAIR_NAMES[p]} onChange={(p) => hangApart(p === 'apart')} />
        </View>
      )}
      {several && (
        <Card icons>
          <Row title="Change" icon="time" tint={TINTS.blue} value={PACE_NAMES[turns.pace]} chevron onPress={askPace} />
          <SwitchRow title="Mixed order" subtitle={turns.mixed ? 'A surprise each time' : 'One after the other, as numbered'} icon="shuffle" tint={TINTS.purple} value={turns.mixed} onValueChange={(mixed) => change({ mixed })} />
        </Card>
      )}
      {canUsePhoto() && several && (
        <Card>
          <View style={styles.photo}>
            <Pressable accessibilityRole="button" accessibilityLabel="Add your own photos" onPress={addOwn} style={styles.photoRow}>
              <View style={[styles.ring, styles.photoRing]}>
                <View style={styles.photoTile}>
                  <Tile id="photo" width={52} height={52} />
                </View>
              </View>
              <Text style={styles.photoName}>Add your own photos</Text>
            </Pressable>
          </View>
        </Card>
      )}
      {canUsePhoto() && !several && (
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
        <Heading>{several ? `Tap to choose · ${ids.length} chosen` : 'All wallpapers'}</Heading>
        <View style={styles.grid}>
          {several && [...photos, ...WALLPAPERS.map((w) => w.id)].map((id) => {
            const on = ids.includes(id);
            const name = isPhoto(id) ? `Photo ${photos.indexOf(id) + 1}` : nameOf(id);
            return (
              <Pressable key={id} accessibilityRole="checkbox" accessibilityLabel={`${name} wallpaper`} accessibilityState={{ checked: on }} onPress={() => flip(id)} style={[styles.cell, { width: cell }]}>
                <View style={[styles.ring, on && styles.on]}>
                  <View style={styles.tile}>
                    <Tile id={isPhoto(id) ? 'photo' : id} photo={id} {...tile} />
                  </View>
                  <View style={[styles.tick, on && styles.ticked]}>
                    {on && (turns.mixed ? <Ionicons name="checkmark" size={15} color="#FFFFFF" /> : <Text style={styles.number}>{ids.indexOf(id) + 1}</Text>)}
                  </View>
                </View>
                <Text numberOfLines={2} style={[styles.name, on && styles.nameOn]}>{name}</Text>
              </Pressable>
            );
          })}
          {!several && CHOICES.map((id) => (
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
        <KeptSwitch name="liveWeather" title="Live weather" subtitle="Soft rain, clouds or sun on the home screen, as it is outside" icon="rainy" tint={TINTS.cyan} onTurned={(on) => on && weather.request()} />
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
  tick: { position: 'absolute', right: 9, top: 9, width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#FFFFFF', backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center' },
  ticked: { backgroundColor: ACCENT },
  number: { color: '#FFFFFF', fontSize: 12.5, lineHeight: 15, fontWeight: '700' },
  photo: { marginHorizontal: -8 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  photoRing: { borderRadius: 20 },
  photoTile: { borderRadius: 14, overflow: 'hidden' },
  photoName: { flex: 1, color: INK, fontSize: 17, fontWeight: '500' },
}));
