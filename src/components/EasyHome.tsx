import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useMemo, useRef, type ComponentRef } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { DefaultApps, InstalledApp } from '../../modules/launcher-kit';
import { openShortcut } from '../apps';
import { askToConfirm } from '../confirm';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { ON_GLASS, Text, TextCap, TextShade } from '../design/systemFont';
import { hasDialer } from '../dialer/native';
import { easyApps, type EasyApp } from '../easy';
import { dialOf, loadEmergency } from '../emergency';
import { shortTime, useMinute } from '../hooks/useMinute';
import { CORNER } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { placeOf } from '../startApp';
import { useCall } from '../useCall';
import { avatarColors, initials, placeCall } from '../widgets/people';
import { useFavourites } from '../widgets/useWidgetData';
import { AppIcon } from './AppIcon';
import { IconImage, openApp, useAppIcon } from './InstalledAppIcon';

/** Larger letters would not fit on the tiles: they are large already. */
const CAP = 1.2;
const PEOPLE = 3;
/** The number for help in every mobile network. */
const HELP = '112';

function Picture({ packageName, size }: { packageName: string; size: number }) {
  const corner = CORNER[useLauncherSettings().settings.iconShape];
  const uri = useAppIcon(packageName, corner);
  return uri ? <IconImage uri={uri} size={size} corner={corner} /> : <View style={{ width: size, height: size }} />;
}

function Tile({ item, size, onHold }: { item: EasyApp; size: number; onHold: () => void }) {
  const picture = useRef<ComponentRef<typeof View>>(null);
  const { app, shortcut, label } = item;
  const open = () => {
    const from = placeOf(picture.current);
    if (app) openApp(app.packageName, { from });
    else if (shortcut) void openShortcut(shortcut, from);
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={open} onLongPress={onHold} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
      <View ref={picture} collapsable={false} pointerEvents="none" importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
        {app ? <Picture packageName={app.packageName} size={size} /> : shortcut && <AppIcon shortcut={shortcut} tileSize={size} />}
      </View>
      <Text numberOfLines={1} style={styles.label}>{label}</Text>
    </Pressable>
  );
}

function People({ active, size }: { active: boolean; size: number }) {
  const { people, request } = useFavourites(active);
  const call = useCall();
  if (people === null) {
    return (
      <Pressable accessibilityRole="button" onPress={request} style={({ pressed }) => [styles.wide, styles.alone, pressed && styles.pressed]}>
        <Ionicons name="people" size={24} color="#FFFFFF" />
        <Text style={styles.word}>Show my people</Text>
      </Pressable>
    );
  }
  if (!people?.length) return null;
  return (
    <View style={styles.people}>
      {people.slice(0, PEOPLE).map((p) => {
        const [from, to] = avatarColors(p.name);
        return (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Call ${p.name}`} onPress={() => call(p.number, p.name)} style={({ pressed }) => [styles.person, pressed && styles.pressed]}>
            <View style={{ width: size, height: size }}>
              <LinearGradient colors={[from, to]} style={[styles.middle, { width: size, height: size, borderRadius: size / 2 }]}>
                <Text style={styles.letters}>{initials(p.name)}</Text>
              </LinearGradient>
              <View style={styles.call}>
                <Ionicons name="call" size={14} color="#FFFFFF" />
              </View>
            </View>
            <Text numberOfLines={1} style={styles.who}>{p.name.split(' ')[0]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Asked first: a finger brushes it easily. The number is the Emergency card's, where one is written there. */
function askForHelp() {
  const card = loadEmergency();
  const own = dialOf(card);
  const number = own || HELP;
  askToConfirm({ title: `Call ${(own && card.contact.trim()) || number}?`, body: own ? number : 'Emergency number', action: 'Call', onYes: () => placeCall(number) });
}

/** The home screen of Easy mode: a large clock, six large apps, three people to call, all apps and help. */
export const EasyHome = memo(function EasyHome({ apps, defaults, active, onAllApps, onSettings }: {
  apps: InstalledApp[];
  defaults: DefaultApps;
  /** On show: nothing is read again behind the app drawer. */
  active: boolean;
  onAllApps: () => void;
  onSettings: () => void;
}) {
  const { settings } = useLauncherSettings();
  const { height } = useWindowDimensions();
  const now = useMinute(active);
  const own = hasDialer && settings.dialer;
  const items = useMemo(() => easyApps(apps, defaults, settings.easyApps, own), [apps, defaults, settings.easyApps, own]);
  // On a short phone everything is a little smaller, so that nothing has to scroll.
  const short = height < 700;
  const size = short ? 46 : 60;
  return (
    <TextCap value={CAP}>
      <TextShade value={ON_GLASS}>
        <View style={styles.page} pointerEvents="box-none">
          <View style={styles.head} pointerEvents="none">
            <Text accessibilityRole="header" maxFontSizeMultiplier={1} style={[styles.clock, short && styles.shortClock]}>{shortTime(now)}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.date}>{now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
          </View>
          <View style={styles.tiles} pointerEvents="box-none">
            {[0, 2, 4].map((at) => (
              <View key={at} style={styles.row} pointerEvents="box-none">
                {items.slice(at, at + 2).map((item) => (
                  <Tile key={item.place} item={item} size={size} onHold={onSettings} />
                ))}
              </View>
            ))}
          </View>
          <People active={active} size={short ? 54 : 66} />
          <View style={styles.foot}>
            <Pressable accessibilityRole="button" accessibilityLabel="All apps" onPress={onAllApps} style={({ pressed }) => [styles.wide, pressed && styles.pressed]}>
              <Ionicons name="apps" size={22} color="#FFFFFF" />
              <Text style={styles.word}>All apps</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="SOS. Call for help" onPress={askForHelp} style={({ pressed }) => [styles.wide, styles.help, pressed && styles.pressed]}>
              <Ionicons name="medkit" size={22} color="#FFFFFF" />
              <Text style={styles.word}>SOS</Text>
            </Pressable>
          </View>
        </View>
      </TextShade>
    </TextCap>
  );
});

const glass = { backgroundColor: 'rgba(255,255,255,0.15)', boxShadow: 'inset 0px 2px 3px -1.5px rgba(255,255,255,0.35)' } as const;
const styles = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 14, gap: 14 },
  head: { alignItems: 'center', marginTop: 4 },
  clock: { color: '#FFFFFF', fontSize: 70, lineHeight: 78, fontWeight: '600' },
  shortClock: { fontSize: 52, lineHeight: 58 },
  date: { color: '#FFFFFF', fontSize: 21, fontWeight: '500' },
  tiles: { flex: 1, gap: 12, justifyContent: 'center' },
  row: { flex: 1, maxHeight: 150, flexDirection: 'row', gap: 12 },
  tile: { flex: 1, borderRadius: 32, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8, ...glass },
  label: { color: '#FFFFFF', fontSize: 20, fontWeight: '600' },
  people: { flexDirection: 'row', justifyContent: 'space-around' },
  person: { alignItems: 'center', gap: 4, width: '30%' },
  middle: { alignItems: 'center', justifyContent: 'center' },
  letters: { color: '#FFFFFF', fontSize: 26, fontWeight: '600' },
  call: { position: 'absolute', right: -4, bottom: -2, width: 27, height: 27, borderRadius: 14, backgroundColor: '#23963F', alignItems: 'center', justifyContent: 'center' },
  who: { color: '#FFFFFF', fontSize: 18, fontWeight: '600' },
  foot: { flexDirection: 'row', gap: 12 },
  wide: { flex: 1, minHeight: 60, borderRadius: 30, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', ...glass },
  alone: { flex: 0 },
  help: { backgroundColor: '#C62F28' },
  word: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  pressed: { opacity: 0.6 },
});
