import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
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
import { type IconName, TEXT, MUTED, INK, type WidgetProps, scaleOf, Shell, Cap, Action, LineWidget, OUTLINE, styles } from './shared';
import { useAskRow } from '../askRows';

export function MusicWidget({ widget, width, height, line, active, apps, editing, onLongPress: onHold }: WidgetProps) {
  const music = useNowPlaying(active);
  useAskRow(widget.id, !editing && widget.size === 'medium' && music.access === false);
  const s = scaleOf(height);
  const p = music.playing;
  const medium = widget.size === 'medium';
  const artSize = medium ? height - 26 : 54 * s;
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
      style={({ pressed }) => [styles.playCircle, { width: 40 * s, height: 40 * s, borderRadius: 20 * s }, pressed && styles.pressed]}
    >
      <Ionicons name={playing ? 'pause' : 'play'} size={18 * s} color={INK} style={!playing && styles.playNudge} />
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
        {artTile(null)}
        <View style={medium ? styles.flex : undefined}>
          <Text numberOfLines={2} style={[styles.title, { fontSize: 13.5 * s, marginBottom: 8 }]}>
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
          <Cap text={name ? 'Not playing' : 'Music'} color="rgba(255,255,255,0.7)" s={s} />
          <Text numberOfLines={1} style={[styles.title, { fontSize: 14.5 * s, marginTop: 3 }]}>
            {name ? `Resume ${name}` : 'Nothing playing'}
          </Text>
          {(!name || !!last?.title) && (
            <Text numberOfLines={1} style={[styles.muted, { fontSize: 12 * s }]}>
              {name ? `Last played: ${last?.title}` : 'Play music in any app'}
            </Text>
          )}
          {medium && name && <View style={styles.mt8}>{playCircle(false, resume)}</View>}
        </View>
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
      <Text numberOfLines={1} style={[styles.title, styles.bold, { fontSize: 14.5 * s }]}>
        {p.title || 'Unknown'}
      </Text>
      <Text numberOfLines={1} style={[styles.muted, { fontSize: 12 * s }]}>
        {p.artist}
      </Text>
    </>
  );
  if (medium) {
    return (
      <Shell {...shell} style={styles.rowCenter}>
        {artTile(p.art)}
        <View style={[styles.flex, styles.musicCol]}>
          <View>
            <Cap text={caption} color="rgba(255,255,255,0.75)" s={s} icon={p.playing ? 'play' : 'pause'} />
            <View style={styles.mt4}>{titles}</View>
          </View>
          <View style={styles.transport}>
            <Pressable accessibilityLabel="Previous" hitSlop={10} disabled={editing} onPress={() => music.control('previous')} onLongPress={onHold}>
              <Ionicons name="play-skip-back" size={21 * s} color={TEXT} />
            </Pressable>
            {playCircle(p.playing, toggle)}
            <Pressable accessibilityLabel="Next" hitSlop={10} disabled={editing} onPress={() => music.control('next')} onLongPress={onHold}>
              <Ionicons name="play-skip-forward" size={21 * s} color={TEXT} />
            </Pressable>
          </View>
        </View>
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
  const ring = (medium ? 62 : 52) * s;
  const stroke = Math.max(4, ring * 0.1);
  const devices: { key: string; icon: IconName; name: string; level: number | null; charging?: boolean }[] = [
    { key: 'phone', icon: battery?.charging ? 'flash' : 'phone-portrait', name: 'Phone', level, charging: battery?.charging },
  ];
  if (buds != null) devices.push({ key: 'buds', icon: 'headset', name: 'Earbuds', level: buds });
  const label = `Battery ${level ?? '–'}%${buds != null ? `, earbuds ${buds}%` : ''}. ${status}`;

  if (line) {
    return (
      <LineWidget
        icon={
          <Ring size={34} stroke={4} pct={(level ?? 0) / 100} color={ringColor(level, battery?.charging)}>
            {battery?.charging && <Ionicons name="flash" size={14} color={TEXT} />}
          </Ring>
        }
        text={level != null ? `${level}%` : 'Battery'}
        detail={status}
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

  if (devices.length === 1 && !medium) {
    return (
      <Shell onLongPress={onHold} width={width} height={height} label={label} editing={editing} style={styles.between}>
        <View style={styles.rowCenter}>
          <Ring size={ring} stroke={stroke} pct={(level ?? 0) / 100} color={ringColor(level, battery?.charging)}>
            <Ionicons name={devices[0].icon} size={ring * 0.36} color={TEXT} />
          </Ring>
        </View>
        <View>
          <Text style={[styles.bigNumber, styles.bold, { fontSize: 30 * s }]}>{level != null ? `${level}%` : '–'}</Text>
          <Text numberOfLines={1} style={[styles.muted, { fontSize: 11.5 * s }]}>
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
            <Text style={[styles.title, styles.bold, { fontSize: 15 * s, marginTop: 5 }]}>{d.level != null ? `${d.level}%` : '–'}</Text>
            {medium && <Text style={[styles.muted, { fontSize: 11 * s }]}>{d.name}</Text>}
          </View>
        ))}
      </View>
      {medium ? (
        <View style={[styles.flex, styles.flexEnd]}>
          <Text style={[styles.bigNumber, { fontSize: 34 * s }]}>{level != null ? `${level}%` : '–'}</Text>
          <Text numberOfLines={2} style={[styles.muted, styles.right, { fontSize: 12 * s }]}>
            {status}
          </Text>
        </View>
      ) : (
        <Text numberOfLines={1} style={[styles.muted, { fontSize: 11 * s }]}>
          {status}
        </Text>
      )}
    </Shell>
  );
}

// ---------- Suggested apps ----------

export function SuggestedWidget({ widget, width, height, apps, editing, onLongPress: onHold }: WidgetProps) {
  const count = widget.size === 'large' ? 8 : 4;
  // Read again on the way back from an app: the list of installed apps stays the same then.
  const [, setBack] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setBack((n) => n + 1));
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
  const rows = Math.ceil(count / cols);
  const pad = 12;
  const header = 18;
  const cellW = (width - pad * 2) / cols;
  const cellH = (height - pad * 2 - header) / rows;
  const showLabels = widget.size !== 'small' && cellH >= 70;
  const tile = Math.max(28, Math.min(cellW - 14, cellH - (showLabels ? 26 : 8), 60));

  return (
    <Shell
      onLongPress={onHold}
      width={width}
      height={height}
      label="Suggested apps"
      editing={editing}
      style={{ padding: pad - OUTLINE }}
    >
      <View style={{ height: header, paddingLeft: 2 }}>
        <Cap text="Suggestions" s={1} />
      </View>
      <View style={styles.grid} pointerEvents={editing ? 'none' : 'auto'}>
        {suggested.map((a) => (
          <View key={a.packageName} style={{ width: cellW, height: cellH, justifyContent: 'center' }}>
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
    return (
      <Shell width={width} height={height} label="App" editing={editing} onLongPress={onHold}>
        <View style={styles.hint}>
          <Ionicons name="grid" size={26} color={MUTED} />
          <Text style={styles.hintText}>App not installed</Text>
        </View>
      </Shell>
    );
  }
  const mine = items.filter((n) => n.packageName === app.packageName).sort((a, b) => b.postTime - a.postTime);
  const latest = mine[0];
  const wide = widget.size !== 'small';
  const tile = Math.min(64, height - 40);
  return (
    <Shell
      width={width}
      height={height}
      label={app.label}
      editing={editing}
      onLongPress={onHold}
      onPress={() => openApp(app.packageName)}
    >
      <View style={wide ? styles.rowCenter : styles.between}>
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
            <Text numberOfLines={1} style={[styles.muted, { fontSize: 12 }]}>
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
  const cols = wide ? 4 : 2;
  const pad = Math.max(12, Math.min(15, width * 0.09));
  const size = Math.max(30, Math.min(wide ? 58 : 44, (width - pad * 2) / cols - 12, (height - pad * 2) / (wide ? 1 : 2) - (wide ? 22 : 8)));
  return (
    <Shell width={width} height={height} label="Favourites" editing={editing} onLongPress={onHold} onPress={people === null ? request : undefined}>
      {!people?.length ? (
        <View style={styles.hint}>
          <Cap text="Favourites" color="#FFD60A" s={s} icon="star" />
          {people === null && <Action text="Show contacts" s={s} />}
          {people && <Text style={[styles.muted, { fontSize: 12.5 * s }]}>No contacts with a number yet</Text>}
        </View>
      ) : (
        <View style={[styles.grid, styles.favGrid]} pointerEvents={editing ? 'none' : 'auto'}>
          {people.map((c) => {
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
                {wide && (
                  <Text numberOfLines={1} style={[styles.title, { fontSize: 11 * s, fontWeight: '500' }]}>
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
  const rows = widget.size === 'large' ? 7 : widget.size === 'medium' ? 4 : 3;
  const missed = calls?.filter((c) => c.type === 'missed').length ?? 0;
  return (
    <Shell width={width} height={height} label="Recent calls" editing={editing} onLongPress={onHold} onPress={calls === null ? request : undefined}>
      <View style={styles.rowBetween}>
        <Cap text="Recents" color="#30D158" s={s} icon="call" />
        {missed > 0 && <Text style={[styles.title, { fontSize: 11 * s, color: '#FF453A' }]}>{missed} missed</Text>}
      </View>
      {!calls?.length ? (
        <View style={styles.hint}>
          {calls === null && <Action text="Show calls" s={s} />}
          {calls && <Text style={[styles.muted, { fontSize: 12.5 * s }]}>No calls yet</Text>}
        </View>
      ) : (
        <View style={styles.callList} pointerEvents={editing ? 'none' : 'auto'}>
          {calls.slice(0, rows).map((c) => {
            const bad = c.type === 'missed' || c.type === 'declined';
            const name = c.name || c.number || 'Unknown';
            const when = `${CALL_MARK[c.type]} ${formatWhen(c.date)}`;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={`Call ${name}`}
                onPress={() => c.number && call(c.number, name)}
                onLongPress={onHold}
                style={({ pressed }) => [twoLine ? undefined : styles.rowCenter, pressed && styles.pressed]}
              >
                <Text numberOfLines={1} style={[twoLine ? undefined : styles.flex, styles.callName, { color: bad ? '#FF453A' : TEXT, fontSize: 13 * s }]}>
                  {name}
                </Text>
                <Text numberOfLines={1} style={[styles.muted, { fontSize: 10.5 * s }]}>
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
