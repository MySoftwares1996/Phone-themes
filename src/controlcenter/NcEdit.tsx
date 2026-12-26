import { View } from 'react-native';

import { themed, ink } from '../pixel/md';
import { LauncherKit } from '../../modules/launcher-kit';
import { EditBar, Grip, Minus, Pill } from '../components/editParts';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { noted } from '../support/errorLog';

/** How the owner has set up the Notification Center. */
export type NcLook = {
  /** A large clock over the list; 0 for none. */
  clock: number;
  /** One app's notifications in a stack, or every one on its own. */
  stack: boolean;
  /** Apps whose words are left out here. */
  hidden: string[];
};

export const CLOCK = { min: 36, max: 110, usual: 64 };
export const DEFAULT_NC: NcLook = { clock: 0, stack: true, hidden: [] };

export function loadNc(): NcLook {
  try {
    const s = (JSON.parse(LauncherKit?.getSetting('ncLook') || '{}') ?? {}) as Partial<NcLook>;
    return {
      clock: typeof s.clock === 'number' && s.clock > 0 ? Math.min(CLOCK.max, Math.max(CLOCK.min, s.clock)) : 0,
      stack: s.stack !== false,
      hidden: Array.isArray(s.hidden) ? s.hidden.filter((p): p is string => typeof p === 'string') : [],
    };
  } catch (e) {
    noted('NotificationCenter')(e);
    return DEFAULT_NC;
  }
}

export const saveNc = (look: NcLook) => LauncherKit?.setSetting('ncLook', JSON.stringify(look));

export function ClockFace({ now, size }: { now: number; size: number }) {
  const time = new Date(now).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]\.?M\.?$/i, '');
  return (
    <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[styles.clock, { fontSize: size, lineHeight: Math.round(size * 1.15) }]}>
      {time}
    </Text>
  );
}

function Card({ title, detail, onPress }: { title: string; detail: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} onPress={onPress} style={styles.card}>
      <Text style={styles.title} numberOfLines={1}>{title}</Text>
      <Text style={styles.detail} numberOfLines={1}>{detail}</Text>
    </Pressable>
  );
}

/** The Notification Center's own editing page. */
export function NcEdit({ look, now, apps, muted, onChange, onBlocked, onCancel, onDone }: {
  look: NcLook;
  now: number;
  /** The apps to offer "hide the words" for. */
  apps: { packageName: string; name: string }[];
  muted: number;
  onChange: (next: NcLook) => void;
  onBlocked: () => void;
  onCancel: () => void;
  onDone: () => void;
}) {
  return (
    <View style={styles.page}>
      <EditBar onCancel={onCancel} onDone={onDone} />
      {look.clock ? (
        <View>
          <View style={styles.box}>
            <ClockFace now={now} size={look.clock} />
            <Minus label="clock" onPress={() => onChange({ ...look, clock: 0 })} />
          </View>
          <Grip label="Clock size" value={look.clock} min={CLOCK.min} max={CLOCK.max} per={1.6} onChange={(clock) => onChange({ ...look, clock })} />
        </View>
      ) : (
        <Pill title="+ Add a clock" onPress={() => onChange({ ...look, clock: CLOCK.usual })} />
      )}
      <Card title="Notification style" detail={look.stack ? 'Stacked by app · tap to change' : 'Every one on its own · tap to change'} onPress={() => onChange({ ...look, stack: !look.stack })} />
      {apps.map((a) => {
        const off = look.hidden.includes(a.packageName);
        return (
          <Card
            key={a.packageName}
            title={a.name}
            detail={off ? 'Words hidden here · tap to show' : 'Words shown · tap to hide'}
            onPress={() => onChange({ ...look, hidden: off ? look.hidden.filter((p) => p !== a.packageName) : [...look.hidden, a.packageName] })}
          />
        );
      })}
      <Card title="Blocked apps" detail={muted ? `${muted} blocked · tap to change` : 'None. Touch and hold a notification to block its app'} onPress={onBlocked} />
    </View>
  );
}

const styles = themed(() => ({
  page: { gap: 12 },
  box: { borderRadius: 24, borderWidth: 1.5, borderColor: ink.a(0.45), paddingVertical: 8 },
  clock: { color: ink.pick('#1C1C28', '#FFFFFF'), fontWeight: '800', textAlign: 'center' },
  card: { borderRadius: 24, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: ink.pick('rgba(255,255,255,0.6)', 'rgba(255,255,255,0.1)'), boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.9), 0px 6px 14px rgba(90,74,138,0.14)' },
  title: { color: ink.pick('#1C1C28', '#FFFFFF'), fontSize: 14, fontWeight: '700' },
  detail: { color: ink.pick('rgba(28,28,40,0.65)', 'rgba(255,255,255,0.68)'), fontSize: 12, marginTop: 2 },
}));
