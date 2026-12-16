import Ionicons from '@expo/vector-icons/Ionicons';
import * as IntentLauncher from 'expo-intent-launcher';
import { useEffect, useMemo, useState, type ComponentProps } from 'react';
import { BackHandler, Linking, PermissionsAndroid, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type RecentCall, type SimCard } from '../../modules/launcher-kit';
import { Avatar, GlassCard, useBackdropTint } from './glass';
import { keyOf, simLabel, useTopInset } from './people';
import { avatarColor, formatDuration, placeCall } from './useCalls';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Who the card is about: a saved contact (with its id) or a bare number, with every number they use. */
export type CardTarget = {
  name: string | null;
  numbers: { number: string; label?: string }[];
  contactId?: string;
  starred?: boolean;
};

const MUTED = 'rgba(255,255,255,0.55)';
const RED = '#FF5A52';
const BLUE = '#3E8BFF';

function dayTitle(ms: number, now: number) {
  const start = new Date(now).setHours(0, 0, 0, 0);
  if (ms >= start) return 'Today';
  if (ms >= start - 86400000) return 'Yesterday';
  if (ms >= start - 6 * 86400000) return new Date(ms).toLocaleDateString([], { weekday: 'long' });
  return new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

function minutes(seconds: number) {
  if (seconds < 60) return formatDuration(seconds);
  return `${Math.round(seconds / 60)} min`;
}

/** Asks once for contacts write access (needed to star a contact). */
async function canWriteContacts() {
  if (Platform.OS !== 'android') return false;
  const p = PermissionsAndroid.PERMISSIONS.WRITE_CONTACTS;
  if (await PermissionsAndroid.check(p)) return true;
  return (await PermissionsAndroid.request(p)) === PermissionsAndroid.RESULTS.GRANTED;
}

/** Stars or un-stars a contact; false when it could not be saved. */
export async function setFavourite(contactId: string, starred: boolean) {
  if (!LauncherKit?.setContactStarred) return false;
  if (!(await canWriteContacts())) return false;
  return LauncherKit.setContactStarred(contactId, starred);
}

/**
 * A person's card: big picture and name, call / message / favourite, their numbers (touch one to call) and the
 * recent calls with them. Back (or Android's Back) returns to the list.
 */
export function ContactCard({
  target,
  sims,
  onBack,
  onChanged,
}: {
  target: CardTarget;
  sims: SimCard[];
  onBack: () => void;
  /** The contact was starred or un-starred (lists read the contacts again). */
  onChanged?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const top = useTopInset();
  const [calls, setCalls] = useState<RecentCall[] | null>(null);
  const [now] = useState(() => Date.now());
  const [starred, setStarred] = useState(!!target.starred);
  const name = target.name || target.numbers[0]?.number || 'Unknown';
  const first = target.numbers[0]?.number ?? '';
  useBackdropTint(avatarColor(name));

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const keys = useMemo(() => new Set(target.numbers.map((n) => keyOf(n.number)).filter(Boolean)), [target]);

  useEffect(() => {
    let alive = true;
    // Newer builds read just this person's calls; older ones read the log and pick them out here.
    const read = LauncherKit?.getRecentCallsForAsync
      ? LauncherKit.getRecentCallsForAsync([...keys], 30)
      : LauncherKit?.getRecentCallsAsync(3000).then((all) => all.filter((c) => keys.has(keyOf(c.number))).slice(0, 30));
    read
      ?.then((mine) => alive && setCalls(mine))
      .catch(() => alive && setCalls([]));
    return () => {
      alive = false;
    };
  }, [keys]);

  const edit = () => {
    if (!target.contactId) {
      IntentLauncher.startActivityAsync('android.intent.action.INSERT', {
        type: 'vnd.android.cursor.dir/contact',
        extra: { phone: first },
      }).catch(() => {});
      return;
    }
    IntentLauncher.startActivityAsync('android.intent.action.EDIT', {
      data: `content://com.android.contacts/contacts/${target.contactId}`,
    }).catch(() => {});
  };

  const toggleStar = async () => {
    if (!target.contactId) return;
    const next = !starred;
    setStarred(next);
    const ok = await setFavourite(target.contactId, next).catch(() => false);
    if (!ok) setStarred(!next);
    else onChanged?.();
  };

  const actions: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; on?: boolean }[] = [
    { icon: 'call', label: 'call', onPress: () => placeCall(first), disabled: !first },
    { icon: 'chatbubble', label: 'message', onPress: () => Linking.openURL(`sms:${first}`).catch(() => {}), disabled: !first },
    target.contactId
      ? { icon: starred ? 'star' : 'star-outline', label: 'favourite', onPress: toggleStar, on: starred }
      : { icon: 'person-add', label: 'add', onPress: edit },
  ];

  return (
    <ScrollView style={styles.fill} contentContainerStyle={{ paddingTop: top + 8, paddingBottom: insets.bottom + 120 }}>
      <View style={styles.topRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
          <Ionicons name="chevron-back" size={18} color="#FFFFFF" />
          <Text style={styles.pillText}>Back</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={edit} style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
          <Text style={styles.pillText}>{target.contactId ? 'Edit' : 'Save'}</Text>
        </Pressable>
      </View>

      <View style={styles.head}>
        <Avatar name={name} size={110} unknown={!target.name} />
        <Text style={styles.name} numberOfLines={2}>
          {name}
        </Text>
      </View>

      <View style={styles.actions}>
        {actions.map((a) => (
          <Pressable
            key={a.label}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            accessibilityState={{ disabled: a.disabled, selected: a.on }}
            disabled={a.disabled}
            onPress={a.onPress}
            style={({ pressed }) => [(pressed || a.disabled) && styles.pressed]}
          >
            <GlassCard radius={18} style={styles.action}>
              <Ionicons name={a.icon} size={22} color={a.on ? '#FFD60A' : '#FFFFFF'} />
              <Text style={styles.actionText}>{a.label}</Text>
            </GlassCard>
          </Pressable>
        ))}
      </View>

      <View style={styles.list}>
        <GlassCard>
          {target.numbers.map((n, i) => (
            <Pressable
              key={n.number}
              accessibilityRole="button"
              accessibilityLabel={`Call ${n.number}`}
              onPress={() => placeCall(n.number)}
              style={({ pressed }) => [styles.numberRow, i > 0 && styles.divider, pressed && styles.rowPressed]}
            >
              <Text style={styles.numberLabel}>{n.label || 'phone'}</Text>
              <Text style={styles.number}>{n.number}</Text>
            </Pressable>
          ))}
        </GlassCard>

        {calls && calls.length > 0 && (
          <>
            <Text style={styles.section}>Recent calls</Text>
            <GlassCard>
              {calls.map((c, i) => {
                const missed = c.type === 'missed' || c.type === 'declined';
                const time = new Date(c.date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
                const detail = missed ? (c.type === 'declined' ? 'declined' : '') : c.duration > 0 ? minutes(c.duration) : 'not connected';
                const sim = simLabel(c.sim, sims);
                return (
                  <View key={c.id} style={[styles.callRow, i > 0 && styles.divider]}>
                    <Text style={[styles.callDay, missed && { color: RED }]}>{dayTitle(c.date, now)}</Text>
                    <View style={styles.callSub}>
                      <Ionicons
                        name={c.type === 'outgoing' ? 'arrow-up' : 'arrow-down'}
                        size={12}
                        color={missed ? RED : MUTED}
                        style={{ transform: [{ rotate: '45deg' }] }}
                      />
                      <Text style={styles.callText}>
                        {[time, detail, sim, target.numbers.length > 1 ? c.number : ''].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </GlassCard>
          </>
        )}
        {calls && calls.length === 0 && <Text style={styles.empty}>No calls with {name} yet.</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pressed: { opacity: 0.5 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 18 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  pillText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  head: { alignItems: 'center', gap: 10, marginTop: 16, paddingHorizontal: 24 },
  name: { color: '#FFFFFF', fontSize: 30, fontWeight: '700', textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginTop: 18 },
  action: { width: 96, height: 66, alignItems: 'center', justifyContent: 'center', gap: 4 },
  actionText: { color: '#FFFFFF', fontSize: 13 },
  list: { paddingHorizontal: 14, marginTop: 20 },
  numberRow: { paddingHorizontal: 18, paddingVertical: 11 },
  rowPressed: { backgroundColor: 'rgba(255,255,255,0.08)' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.1)' },
  numberLabel: { color: MUTED, fontSize: 13 },
  number: { color: BLUE, fontSize: 17, marginTop: 3 },
  section: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    paddingLeft: 6,
    paddingTop: 18,
    paddingBottom: 8,
  },
  callRow: { paddingHorizontal: 18, paddingVertical: 10 },
  callDay: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  callSub: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  callText: { color: MUTED, fontSize: 13 },
  empty: { color: MUTED, fontSize: 15, textAlign: 'center', paddingTop: 30 },
});
