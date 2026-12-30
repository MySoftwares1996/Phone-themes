import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { startTransition, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState, Image, StyleSheet, View } from 'react-native';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { InstalledAppIcon, openApp } from '../../components/InstalledAppIcon';
import type { InstalledApp, RecentCall } from '../../../modules/launcher-kit';
import { useNotifications } from '../../hooks/useNotifications';
import { getOpenedApps } from '../../openedApps';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { askToConfirm } from '../../confirm';
import { avatarColors, formatWhen, initials, placeCall } from '../people';
import { lastMusic, useBattery, useFavourites, useNowPlaying, useRecentCalls } from '../useWidgetData';
import { type IconName, TEXT, MUTED, INK, type WidgetProps, scaleOf, padOf, roomOf, signOf, fitsIn, grown, BOLD_LINE, LINE, LOW, NARROW, Beside, Shell, Cap, Action, LineWidget, OUTLINE, styles, easy } from './shared';
import { useAskRow } from '../askRows';

export function MusicWidget({ widget, width, height, line, active, apps, editing, onLongPress: onHold }: WidgetProps) {
  const music = useNowPlaying(active);
  useAskRow(widget.id, !editing && widget.size === 'medium' && music.access === false);
  const s = scaleOf(height);
  const p = music.playing;
  const medium = widget.size === 'medium';
  const narrow = width < NARROW;
  const low = !medium && height < LOW;
  const room = height - padOf(width) * 2;
  const lowRoom = roomOf(width, height);
  // On a card of half the width the cover gives way to the two lines under it.
  const artSize = medium ? height - 26 : low ? signOf(height) : Math.min(54 * s, Math.max(40, room - 37));
  // The button is never higher than the card.
  const play = Math.min(46 * s, height - 14);
  const radius = artSize * 0.16;
  const appLabel = (pkg?: string) => apps.find((a) => a.packageName === pkg)?.label;

  const artTile = (uri?: string | null) =>
    uri ? (
      <Image source={{ uri }} style={[styles.art, { width: artSize, height: artSize, borderRadius: radius }]} />
    ) : (
      <View style={[styles.art, { width: artSize, height: artSize, borderRadius: radius, overflow: 'hidden' }]}>
        <LinearGradient colors={['#FF375F', '#FF6A3D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.centerBoth]}>
          <Ionicons name="musical-notes" size={artSize * 0.42} color={TEXT} />
        </LinearGradient>
      </View>
    );

  const playCircle = (playing: boolean, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={playing ? 'Pause' : 'Play'}
      hitSlop={8}
      disabled={editing}
      onPress={onPress}
      onLongPress={onHold}
      style={({ pressed }) => [styles.playCircle, { width: play, height: play, borderRadius: play / 2 }, pressed && styles.pressed]}
    >
      <Ionicons name={playing ? 'pause' : 'play'} size={play * 0.456} color={INK} style={!playing && styles.playNudge} />
    </Pressable>
  );

  if (line) {
    // Nothing to show until the user allows it: one line, not a whole card.
    return (
      <LineWidget
        icon={
          <View style={[styles.lineIcon, { backgroundColor: '#FF375F' }]}>
            <Ionicons name="musical-notes" size={18} color={TEXT} />
          </View>
        }
        text="Music"
        action="Allow access"
        width={width}
        height={height}
        label="Music. Allow access to see what's playing"
        onPress={music.requestAccess}
        onLongPress={onHold}
        editing={editing}
      />
    );
  }

  // The words and the button under them need 51, and two lines more where the words are as wide as the card.
  if (music.access === false && (low || (medium && (height < 84 || (width < 230 && height < 100))))) {
    return (
      <Shell onLongPress={onHold} width={width} height={height} onPress={music.requestAccess} label="Music" editing={editing} style={[styles.low, narrow && styles.centerBoth]}>
        <Beside sign={artTile(null)} title={narrow ? undefined : 'Music'} text={narrow ? undefined : 'Tap to allow'} room={lowRoom} />
      </Shell>
    );
  }

  if (music.access === false) {
    return (
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={music.requestAccess}
        label="Music"
        editing={editing}
        style={medium ? styles.rowCenter : styles.between}
      >
        {(medium || room >= artSize + 80) && artTile(null)}
        <View style={medium ? styles.flex : undefined}>
          <Text numberOfLines={2} style={[styles.title, { fontSize: easy(13.5 * s), marginBottom: 8 }]}>
            {"See what's playing"}
          </Text>
          <Action text="Allow access" s={s} />
        </View>
      </Shell>
    );
  }

  if (!p) {
    const last = lastMusic();
    const name = appLabel(last?.packageName);
    const resume = () => (last?.packageName ? openApp(last.packageName) : undefined);
    // Three lines are 55 high. The button goes under them where there is room for both, and else to the right of them.
    const under = medium && room >= 63 + play;
    const three = medium || room - artSize >= 55;
    if (low || (medium && (height < 66 || (!!name && width < 240)))) {
      const words = narrow ? {} : name ? { title: 'Resume', text: last?.title || name } : { title: 'Music', text: 'Nothing playing' };
      return (
        <Shell onLongPress={onHold} width={width} height={height} onPress={resume} label="Music" editing={editing} style={[styles.low, narrow && styles.centerBoth]}>
          <Beside sign={artTile(null)} {...words} room={lowRoom} />
          {medium && !!name && playCircle(false, resume)}
        </Shell>
      );
    }
    return (
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={resume}
        label="Music"
        editing={editing}
        style={medium ? styles.rowCenter : styles.between}
      >
        {medium ? (
          artTile(null)
        ) : (
          <View style={styles.rowBetween}>
            {artTile(null)}
            {name && playCircle(false, resume)}
          </View>
        )}
        <View style={medium ? styles.flex : undefined}>
          {three && <Cap text={name ? 'Not playing' : 'Music'} color="rgba(255,255,255,0.7)" s={s} />}
          <Text numberOfLines={1} style={[styles.title, { fontSize: easy(14.5 * s), marginTop: three ? 3 : 0 }]}>
            {name ? `Resume ${name}` : 'Nothing playing'}
          </Text>
          {(!name || !!last?.title) && (
            <Text numberOfLines={1} style={[styles.muted, { fontSize: easy(12 * s) }]}>
              {name ? `Last played: ${last?.title}` : fitsIn('Play music in any app', width - padOf(width) * 2 - (medium ? artSize + 14 : 0)) ? 'Play music in any app' : 'Play any song'}
            </Text>
          )}
          {under && name && <View style={styles.mt8}>{playCircle(false, resume)}</View>}
        </View>
        {medium && !under && name && playCircle(false, resume)}
      </Shell>
    );
  }

  // The card takes the album's colours: the art itself, blurred and dimmed, fills the background.
  const decor = p.art ? (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image source={{ uri: p.art }} blurRadius={28} style={[StyleSheet.absoluteFill, styles.artBlur]} />
      <LinearGradient colors={['rgba(0,0,0,0.18)', 'rgba(0,0,0,0.5)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
    </View>
  ) : undefined;
  const caption = appLabel(p.packageName) ?? 'Music';
  const toggle = () => music.control(p.playing ? 'pause' : 'play');
  const shell = {
    onLongPress: onHold,
    width,
    height,
    onPress: () => openApp(p.packageName),
    label: `Music: ${p.title || 'playing'}`,
    editing,
    decor,
    fixed: true,
  };
  const titles = (
    <>
      <Text numberOfLines={1} style={[styles.title, styles.bold, { fontSize: Math.max(14.5, 15.5 * s) }]}>
        {p.title || 'Unknown'}
      </Text>
      <Text numberOfLines={1} style={[styles.muted, { fontSize: easy(12 * s) }]}>
        {p.artist}
      </Text>
    </>
  );
  if (medium) {
    // The buttons come first; then the song, the band and the app's name, as far as there is room.
    const spare = room - 4 - play;
    return (
      <Shell {...shell} style={styles.rowCenter}>
        {artTile(p.art)}
        <View style={[styles.flex, spare >= 18 * s ? styles.musicCol : styles.lowColumn]}>
          {spare >= 18 * s && (
            <View>
              {spare >= 19 + 33 * s && <Cap text={caption} color="rgba(255,255,255,0.75)" s={s} icon={p.playing ? 'play' : 'pause'} />}
              <View style={spare >= 19 + 33 * s && styles.mt4}>{spare >= 33 * s ? titles : titles.props.children[0]}</View>
            </View>
          )}
          <View style={styles.transport}>
            <Pressable accessibilityLabel="Previous" hitSlop={10} disabled={editing} onPress={() => music.control('previous')} onLongPress={onHold}>
              <Ionicons name="play-skip-back" size={Math.min(27 * s, play)} color={TEXT} />
            </Pressable>
            {playCircle(p.playing, toggle)}
            <Pressable accessibilityLabel="Next" hitSlop={10} disabled={editing} onPress={() => music.control('next')} onLongPress={onHold}>
              <Ionicons name="play-skip-forward" size={Math.min(27 * s, play)} color={TEXT} />
            </Pressable>
          </View>
        </View>
      </Shell>
    );
  }
  if (low) {
    // The button lies on the cover: there is no room beside it.
    const button = (
      <View style={styles.centerBoth}>
        {artTile(p.art)}
        <View style={[StyleSheet.absoluteFill, styles.centerBoth]}>{playCircle(p.playing, toggle)}</View>
      </View>
    );
    return (
      <Shell {...shell} style={[styles.low, narrow && styles.centerBoth]}>
        <Beside sign={button} title={narrow ? undefined : p.title || 'Unknown'} text={narrow ? undefined : p.artist} room={lowRoom} />
      </Shell>
    );
  }
  return (
    <Shell {...shell} style={styles.between}>
      <View style={styles.rowBetween}>
        {artTile(p.art)}
        {playCircle(p.playing, toggle)}
      </View>
      <View>{titles}</View>
    </Shell>
  );
}

// ---------- Battery ----------

/**
 * A progress ring without SVG: each half of the circle shows a half-ring (a circle bordered on two sides),
 * rotated and clipped to that half.
 */
export function Ring({ size, stroke, pct, color, children }: { size: number; stroke: number; pct: number; color: string; children?: ReactNode }) {
  const p = Math.max(0, Math.min(1, pct));
  const half = (side: 'right' | 'left', rotation: number) => (
    <View style={[styles.ringClip, { width: size / 2, height: size, left: side === 'right' ? size / 2 : 0 }]}>
      <View
        style={{
          position: 'absolute',
          left: side === 'right' ? -size / 2 : 0,
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: stroke,
          borderTopColor: color,
          borderRightColor: color,
          borderBottomColor: 'transparent',
          borderLeftColor: 'transparent',
          transform: [{ rotate: `${rotation}deg` }],
        }}
      />
    </View>
  );
  return (
    <View style={{ width: size, height: size }}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: stroke, borderColor: 'rgba(255,255,255,0.16)' }]} />
      {p > 0 && half('right', p >= 0.5 ? 45 : 360 * p - 135)}
      {p > 0.5 && half('left', 360 * p - 135)}
      <View style={[StyleSheet.absoluteFill, styles.centerBoth]}>{children}</View>
    </View>
  );
}

const ringColor = (level: number | null, charging?: boolean) =>
  level != null && level <= 20 && !charging ? '#FF453A' : '#30D158';

export function BatteryWidget({ widget, width, height, line, active, editing, onLongPress: onHold }: WidgetProps) {
  const battery = useBattery(active);
  const s = scaleOf(height);
  const level = battery?.batteryLevel ?? null;
  const buds = battery?.buds ?? null;
  const medium = widget.size === 'medium';
  // A full battery is not charging any more, though the charger is still in.
  const filling = !!battery?.charging && level !== 100;
  const status = battery?.charging
    ? level === 100
      ? 'Fully charged'
      : 'Charging'
    : battery?.hoursLeft != null
      ? battery.hoursLeft >= 1
        ? `About ${battery.hoursLeft} h left`
        : 'Less than 1 h left'
      : level != null && level <= 20
        ? 'Low battery'
        : 'Phone battery';
  const low = height < LOW;
  const room = height - padOf(width) * 2;
  // Under each ring stands its level; a low widget has no room for more words there.
  const ring = Math.min((medium ? 62 : 52) * s, room - 5 - 20 * s - (medium && !low ? 15 * s : 0));
  const stroke = Math.max(4, ring * 0.1);
  const devices: { key: string; icon: IconName; name: string; level: number | null; charging?: boolean }[] = [
    { key: 'phone', icon: filling ? 'flash' : 'phone-portrait', name: 'Phone', level, charging: battery?.charging },
  ];
  if (buds != null) devices.push({ key: 'buds', icon: 'headset', name: 'Earbuds', level: buds });
  const hours = battery?.hoursLeft;
  /** The status in a word or two, for where there is room for no more. */
  const brief = battery?.charging ? (level === 100 ? 'Full' : 'Charging') : hours != null ? (hours >= 1 ? `${hours} h left` : 'Under 1 h') : level != null && level <= 20 ? 'Low' : 'Phone';
  const levelOf = (n: number | null) => (n != null ? `${n}%` : '–');
  const label = `Battery ${level ?? '–'}%${buds != null ? `, earbuds ${buds}%` : ''}. ${status}`;

  if (line) {
    return (
      <LineWidget
        icon={
          <Ring size={34} stroke={4} pct={(level ?? 0) / 100} color={ringColor(level, battery?.charging)}>
            {filling && <Ionicons name="flash" size={14} color={TEXT} />}
          </Ring>
        }
        text={level != null ? `${level}%` : 'Battery'}
        detail={width >= 250 ? status : buds != null ? undefined : brief}
        trailing={
          buds != null && (
            <View style={styles.rowCenterTight}>
              <Ionicons name="headset" size={16} color={MUTED} />
              <Text style={styles.lineText}>{buds}%</Text>
            </View>
          )
        }
        width={width}
        height={height}
        label={label}
        onLongPress={onHold}
        editing={editing}
      />
    );
  }

  if (devices.length === 1 && !medium && low) {
    // Beside the ring there has to be room for the level.
    const alone = width < 118;
    const size = alone ? Math.min(60, height - 18) : signOf(height);
    return (
      <Shell onLongPress={onHold} width={width} height={height} label={label} editing={editing} style={[styles.low, alone && styles.centerBoth]}>
        <Beside
          sign={
            <Ring size={size} stroke={Math.max(4, size * 0.1)} pct={(level ?? 0) / 100} color={ringColor(level, battery?.charging)}>
              {alone ? <Text style={[styles.title, styles.bold, { fontSize: size * 0.32 }]}>{level ?? '–'}</Text> : <Ionicons name={devices[0].icon} size={size * 0.36} color={TEXT} />}
            </Ring>
          }
          title={alone ? undefined : levelOf(level)}
          big
          text={alone || !fitsIn(brief, width - padOf(width) * 2 - size - 10) ? undefined : brief}
          room={roomOf(width, height)}
        />
      </Shell>
    );
  }
  const two = devices.length > 1;
  if (medium ? height < 84 : two && ring < 24) {
    // No room for the level under a ring: beside it then, and where there is no room for that either, in words alone.
    const cell = (width - padOf(width) * 2 - 14 * (devices.length - 1)) / devices.length;
    const size = Math.min(signOf(height), cell - 46);
    const rings = medium && size >= 26;
    const across = rings ? cell - size - 8 : width - padOf(width) * 2 - 56;
    const about = (d: (typeof devices)[number]) => (d.key !== 'phone' ? d.name : fitsIn(status, across) ? status : brief);
    return (
      <Shell onLongPress={onHold} width={width} height={height} label={label} editing={editing} style={rings ? styles.rowCenter : styles.lowColumn}>
        {devices.map((d) =>
          rings ? (
            <View key={d.key} style={[styles.flex, styles.low, styles.tight]}>
              <Ring size={size} stroke={Math.max(3.5, size * 0.1)} pct={(d.level ?? 0) / 100} color={ringColor(d.level, d.charging)}>
                <Ionicons name={d.icon} size={size * 0.4} color={TEXT} />
              </Ring>
              <Beside sign={null} title={levelOf(d.level)} big={across >= 56} text={fitsIn(about(d), across) ? about(d) : undefined} room={roomOf(width, height)} />
            </View>
          ) : (
            <View key={d.key} style={styles.rowCenterTight}>
              <Ionicons name={d.icon} size={14} color={ringColor(d.level, d.charging)} />
              <Text style={[styles.title, styles.bold, { fontSize: 13 }]}>{levelOf(d.level)}</Text>
              {medium && <Text style={[styles.muted, { fontSize: 13 }]}>{about(d)}</Text>}
            </View>
          ),
        )}
      </Shell>
    );
  }
  // Two rings on a short row leave no room for the large number, which only says the first level again.
  const small = medium && two && width < 230;
  if (devices.length === 1 && !medium) {
    return (
      <Shell onLongPress={onHold} width={width} height={height} label={label} editing={editing} style={styles.between}>
        <View style={styles.rowCenter}>
          <Ring size={ring} stroke={stroke} pct={(level ?? 0) / 100} color={ringColor(level, battery?.charging)}>
            <Ionicons name={devices[0].icon} size={ring * 0.36} color={TEXT} />
          </Ring>
        </View>
        <View>
          <Text style={[styles.bigNumber, styles.bold, { fontSize: 30 * s }]}>{levelOf(level)}</Text>
          <Text numberOfLines={1} style={[styles.muted, { fontSize: easy(11.5 * s) }]}>
            {status}
          </Text>
        </View>
      </Shell>
    );
  }
  return (
    <Shell onLongPress={onHold} width={width} height={height} label={label} editing={editing} style={medium ? styles.rowCenter : styles.between}>
      <View style={[styles.ringRow, { gap: (medium ? 18 : 10) * s }]}>
        {devices.map((d) => (
          <View key={d.key} style={styles.ringCell}>
            <Ring size={ring} stroke={stroke} pct={(d.level ?? 0) / 100} color={ringColor(d.level, d.charging)}>
              <Ionicons name={d.icon} size={ring * 0.36} color={TEXT} />
            </Ring>
            <Text style={[styles.title, styles.bold, { fontSize: easy(15 * s), marginTop: 5 }]}>{levelOf(d.level)}</Text>
            {medium && !low && <Text style={[styles.muted, { fontSize: easy(11 * s) }]}>{d.name}</Text>}
          </View>
        ))}
      </View>
      {medium ? (
        <View style={[styles.flex, styles.flexEnd]}>
          {!small && <Text style={[styles.bigNumber, { fontSize: 34 * s }]}>{levelOf(level)}</Text>}
          <Text numberOfLines={2} style={[styles.muted, styles.right, { fontSize: easy(12 * s) }]}>
            {small ? brief : status}
          </Text>
        </View>
      ) : !low ? (
        <Text numberOfLines={1} style={[styles.muted, { fontSize: easy(11 * s) }]}>
          {status}
        </Text>
      ) : null}
    </Shell>
  );
}

// ---------- Suggested apps ----------

export function SuggestedWidget({ widget, width, height, apps, editing, onLongPress: onHold }: WidgetProps) {
  const count = widget.size === 'large' ? 8 : 4;
  // Read again on the way back from an app: the list of installed apps stays the same then.
  const [, setBack] = useState(0);
  useEffect(() => {
    // Not before what the person is waiting for: a centre that comes over the home screen makes itself heard here too.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && startTransition(() => setBack((n) => n + 1)));
    return () => sub.remove();
  }, []);
  const opened = getOpenedApps().join();
  const suggested = useMemo(() => {
    const byPackage = new Map(apps.map((a) => [a.packageName, a]));
    const recent = opened
      .split(',')
      .map((p) => byPackage.get(p))
      .filter((a): a is InstalledApp => !!a);
    const rest = apps.filter((a) => !recent.includes(a));
    return [...recent, ...rest].slice(0, count);
  }, [apps, count, opened]);

  const cols = widget.size === 'small' ? 2 : 4;
  // A low one is a single row of icons, without the word above it.
  const low = height < LOW;
  const rows = low ? 1 : Math.ceil(count / cols);
  const pad = 12;
  const header = low ? 0 : 18;
  const cellW = (width - pad * 2) / cols;
  const cellH = (height - pad * 2 - header) / rows;
  // Names only where most of them stand whole.
  const showLabels = widget.size !== 'small' && cellH >= 70 && cellW >= 52;
  const tile = Math.max(24, Math.min(cellW - (low ? 6 : 14), cellH - (showLabels ? 26 : low ? 0 : 8), 60));

  return (
    <Shell
      onLongPress={onHold}
      width={width}
      height={height}
      label="Suggested apps"
      editing={editing}
      style={{ padding: pad - OUTLINE }}
    >
      {!low && (
        <View style={{ height: header, paddingLeft: 2 }}>
          <Cap text="Suggestions" s={1} />
        </View>
      )}
      <View style={styles.grid} pointerEvents={editing ? 'none' : 'auto'}>
        {suggested.slice(0, rows * cols).map((a) => (
          <View key={a.packageName} style={{ width: cellW, height: cellH, paddingHorizontal: 2, justifyContent: 'center' }}>
            <InstalledAppIcon app={a} width="100%" tileSize={tile} showLabel={showLabels} onLongPress={onHold} />
          </View>
        ))}
      </View>
    </Shell>
  );
}

// ---------- App, world clock, favourites, recent calls ----------

/** Any installed app: its icon, its latest notification, and one tap to open it. */
export function AppWidget({ widget, width, height, active, apps, editing, onLongPress: onHold }: WidgetProps) {
  const app = apps.find((a) => a.packageName === widget.app);
  const items = useNotifications(active);
  if (!app) {
    const icon = <Ionicons name="grid" size={26} color={MUTED} />;
    const tight = height < LOW || width < NARROW;
    return (
      <Shell width={width} height={height} label="App not installed" editing={editing} onLongPress={onHold} style={tight && (width < NARROW ? styles.centerBoth : styles.low)}>
        {!tight ? (
          <View style={styles.hint}>
            {icon}
            <Text style={styles.hintText}>App not installed</Text>
          </View>
        ) : width < NARROW ? (
          <Text style={[styles.hintText, styles.mid, { fontSize: 13 }]}>App not installed</Text>
        ) : (
          <Beside sign={icon} title={height >= 54 || fitsIn('App not installed', width - padOf(width) * 2 - 36, true) ? 'App not installed' : 'Not installed'} lines={2} room={roomOf(width, height)} />
        )}
      </Shell>
    );
  }
  const mine = items.filter((n) => n.packageName === app.packageName).sort((a, b) => b.postTime - a.postTime);
  const latest = mine[0];
  const wide = widget.size !== 'small';
  const low = height < LOW;
  const tile = low ? signOf(height) : Math.min(64, height - 40);
  if (low) {
    const narrow = width < NARROW;
    // The icon says which app it is; the words are for its newest notification.
    const words = narrow ? {} : wide && latest ? { title: latest.title || app.label, text: latest.text } : { title: app.label, text: wide ? (fitsIn('No new notifications', width - padOf(width) * 2 - tile - 10) ? 'No new notifications' : 'Nothing new') : mine.length > 0 ? `${mine.length} new` : 'Tap to open' };
    return (
      <Shell width={width} height={height} label={app.label} editing={editing} onLongPress={onHold} onPress={() => openApp(app.packageName)} style={[styles.low, narrow && styles.centerBoth]}>
        <Beside
          sign={
            <View pointerEvents="none">
              <InstalledAppIcon app={app} width={tile} tileSize={tile} showLabel={false} />
            </View>
          }
          {...words}
          room={roomOf(width, height)}
        />
      </Shell>
    );
  }
  return (
    <Shell
      width={width}
      height={height}
      label={app.label}
      editing={editing}
      onLongPress={onHold}
      onPress={() => openApp(app.packageName)}
    >
      <View style={[styles.flex, wide ? styles.rowCenter : styles.between]}>
        <View pointerEvents="none">
          <InstalledAppIcon app={app} width={tile} tileSize={tile} showLabel={false} />
        </View>
        {wide ? (
          <View style={styles.flex}>
            <Text numberOfLines={1} style={[styles.title, { fontSize: 16 }]}>
              {app.label}
            </Text>
            {latest ? (
              <>
                <Text numberOfLines={1} style={[styles.title, { fontSize: 13, marginTop: 4 }]}>
                  {latest.title}
                </Text>
                <Text numberOfLines={2} style={[styles.muted, { fontSize: 13 }]}>
                  {latest.text}
                </Text>
              </>
            ) : (
              <Text numberOfLines={2} style={[styles.muted, { fontSize: 13, marginTop: 4 }]}>
                No new notifications
              </Text>
            )}
          </View>
        ) : (
          <View>
            <Text numberOfLines={1} style={[styles.title, { fontSize: 14 }]}>
              {app.label}
            </Text>
            <Text numberOfLines={1} style={[styles.muted, { fontSize: 13 }]}>
              {mine.length > 0 ? `${mine.length} new` : 'Tap to open'}
            </Text>
          </View>
        )}
      </View>
    </Shell>
  );
}

/** Calls, after asking when Settings says so: a widget is easily brushed. */
function useCall() {
  const { askBeforeCalling } = useLauncherSettings().settings;
  return (number: string, who: string) => {
    if (!askBeforeCalling) return placeCall(number);
    askToConfirm({ title: `Call ${who}?`, body: number, action: 'Call', onYes: () => placeCall(number) });
  };
}

/** Starred contacts as round coloured avatars: tap to call. Asks for Contacts when tapped. */
export function FavouritesWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const call = useCall();
  const { people, request } = useFavourites(active);
  const s = scaleOf(height);
  const wide = widget.size !== 'small';
  const pad = padOf(width);
  // A low small one has room for one row: two people. On a short row three have room for their names, four have not.
  const low = height < LOW;
  const cols = wide ? (width < 200 ? 3 : 4) : 2;
  const rows = wide || low ? 1 : 2;
  const room = low ? roomOf(width, height) : height - pad * 2;
  const names = wide && room >= 28 + 4 + LINE * grown();
  const size = Math.max(24, Math.min(wide ? 58 : 44, (width - pad * 2) / cols - (low ? 6 : 12), room / rows - (names ? 6 + LINE * grown() : low ? 0 : 8)));
  if (!people?.length && low) {
    const narrow = width < NARROW;
    return (
      <Shell width={width} height={height} label={people ? 'Favourites. No contacts with a number yet' : 'Favourites. Tap to allow'} editing={editing} onLongPress={onHold} onPress={people === null ? request : undefined} style={[styles.low, narrow && styles.centerBoth]}>
        <Beside sign={<Ionicons name="star" size={26} color="#FFD60A" />} title={narrow ? undefined : 'Favourites'} text={narrow ? undefined : people ? (fitsIn('No numbers yet', width - padOf(width) * 2 - 36) ? 'No numbers yet' : 'None yet') : 'Tap to allow'} room={room} />
      </Shell>
    );
  }
  return (
    <Shell width={width} height={height} label="Favourites" editing={editing} onLongPress={onHold} onPress={people === null ? request : undefined}>
      {!people?.length ? (
        <View style={styles.hint}>
          <Cap text="Favourites" color="#FFD60A" s={s} icon="star" />
          {people === null && <Action text="Show contacts" s={s} />}
          {people && <Text style={[styles.muted, { fontSize: easy(12.5 * s) }]}>No contacts with a number yet</Text>}
        </View>
      ) : (
        <View style={[styles.grid, styles.favGrid]} pointerEvents={editing ? 'none' : 'auto'}>
          {people.slice(0, rows * cols).map((c) => {
            const [from, to] = avatarColors(c.name);
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={`Call ${c.name}`}
                onPress={() => call(c.number, c.name)}
                onLongPress={onHold}
                style={({ pressed }) => [{ width: (width - pad * 2) / cols, alignItems: 'center', gap: 4 }, pressed && styles.pressed]}
              >
                <View style={[styles.avatarShadow, { width: size, height: size, borderRadius: size / 2 }]}>
                  <LinearGradient
                    colors={[from, to]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.centerBoth, { width: size, height: size, borderRadius: size / 2 }]}
                  >
                    <Text style={[styles.avatarText, { fontSize: size * 0.38 }]}>{initials(c.name)}</Text>
                  </LinearGradient>
                </View>
                {names && (
                  <Text numberOfLines={1} style={[styles.title, styles.mid, { fontSize: easy(11 * s), fontWeight: '500', paddingHorizontal: 2 }]}>
                    {c.name.split(' ')[0]}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      )}
    </Shell>
  );
}

const CALL_MARK: Record<RecentCall['type'], string> = {
  incoming: '↙',
  outgoing: '↗',
  missed: '✕ missed ·',
  declined: '✕ declined ·',
};

/** The latest calls; missed ones in red. Tap a row to call back. Asks for the call history when tapped. */
export function CallsWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const call = useCall();
  const { calls, request } = useRecentCalls(active);
  const s = scaleOf(widget.size === 'large' ? 160 : height);
  const twoLine = widget.size !== 'medium';
  const low = height < LOW;
  const room = (low ? roomOf(width, height) : height - padOf(width) * 2) / grown();
  const lineH = twoLine ? 33 * s : Math.max(BOLD_LINE, 18 * s);
  // The head gives way where it would leave room for one call only.
  const head = !low || room >= 17 + 2 * lineH;
  // As many as there is room for under it.
  const rows = Math.max(1, Math.min(widget.size === 'large' ? 7 : 4, Math.floor((room - (head ? 17 : 0) + 0.5) / lineH)));
  const missed = calls?.filter((c) => c.type === 'missed').length ?? 0;
  // On a short row the red cross alone says that it was missed: the name needs the room.
  const mark = (c: RecentCall) => (twoLine || width >= 250 || !/^✕/.test(CALL_MARK[c.type]) ? CALL_MARK[c.type] : '✕');
  if (!calls?.length && height < 84) {
    return (
      <Shell width={width} height={height} label="Recent calls" editing={editing} onLongPress={onHold} onPress={calls === null ? request : undefined} style={styles.low}>
        <Beside sign={<Ionicons name="call" size={26} color="#30D158" />} title="Recents" text={calls ? 'No calls yet' : 'Tap to allow'} room={roomOf(width, height)} />
      </Shell>
    );
  }
  return (
    <Shell width={width} height={height} label="Recent calls" editing={editing} onLongPress={onHold} onPress={calls === null ? request : undefined} style={low && styles.lowColumn}>
      {head && (
        <View style={styles.rowBetween}>
          <Cap text="Recents" color="#30D158" s={s} icon="call" />
          {missed > 0 && <Text style={[styles.title, { fontSize: easy(11 * s), color: '#FF453A' }]}>{missed} missed</Text>}
        </View>
      )}
      {!calls?.length ? (
        <View style={styles.hint}>
          {calls === null && <Action text="Show calls" s={s} />}
          {calls && <Text style={[styles.muted, { fontSize: easy(12.5 * s) }]}>No calls yet</Text>}
        </View>
      ) : (
        <View style={head && styles.callList} pointerEvents={editing ? 'none' : 'auto'}>
          {calls.slice(0, rows).map((c) => {
            const bad = c.type === 'missed' || c.type === 'declined';
            const name = c.name || c.number || 'Unknown';
            const when = `${mark(c)} ${formatWhen(c.date)}`;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={`Call ${name}`}
                onPress={() => c.number && call(c.number, name)}
                onLongPress={onHold}
                style={({ pressed }) => [twoLine ? undefined : styles.rowCenter, pressed && styles.pressed]}
              >
                {/* Of a number the last digits tell more than the first. */}
                <Text numberOfLines={1} ellipsizeMode={c.name ? 'tail' : 'head'} style={[twoLine ? undefined : styles.flex, styles.callName, { color: bad ? '#FF453A' : TEXT, fontSize: easy(13 * s) }]}>
                  {name}
                </Text>
                <Text numberOfLines={1} style={[styles.muted, { fontSize: easy(10.5 * s) }]}>
                  {when}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </Shell>
  );
}

// ---------- Editor popup (notes, weight) ----------
