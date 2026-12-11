import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState, type ComponentProps } from 'react';
import { BackHandler, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit, type RecentCall } from '../../modules/launcher-kit';
import { Glass } from '../components/Glass';
import { avatarColor, formatDuration, initials, placeCall } from './useCalls';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Who to show the history of: a contact or a bare number, with every number they use. */
export type HistoryTarget = { name: string | null; numbers: { number: string; label?: string }[] };

const MUTED = 'rgba(235,235,245,0.6)';
const RED = '#FF453A';
const GREEN = '#34C759';

/** "+91 98480 12345", "098480 12345" and "9848012345" are the same line: compare the last 10 digits. */
const keyOf = (n: string) => {
  const digits = n.replace(/\D/g, '');
  return digits.length >= 7 ? digits.slice(-10) : n.trim();
};

const KIND: Record<RecentCall['type'], { icon: IconName; label: string; color: string }> = {
  outgoing: { icon: 'arrow-up-circle', label: 'Outgoing call', color: '#64D2FF' },
  incoming: { icon: 'arrow-down-circle', label: 'Incoming call', color: GREEN },
  missed: { icon: 'close-circle', label: 'Missed call', color: RED },
  declined: { icon: 'remove-circle', label: 'Declined call', color: RED },
};

function dayTitle(ms: number, now: number) {
  const start = new Date(now).setHours(0, 0, 0, 0);
  if (ms >= start) return 'Today';
  if (ms >= start - 86400000) return 'Yesterday';
  return new Date(ms).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function detailOf(c: RecentCall) {
  if (c.type === 'missed') return 'Not answered';
  if (c.type === 'declined') return 'Declined';
  return c.duration > 0 ? formatDuration(c.duration) : 'Not connected';
}

/**
 * Every call with one person or number: who, when, how long, and a Call
 * button per number. Back (or Android's Back) returns to the list.
 */
export function CallHistory({ target, onBack }: { target: HistoryTarget; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const [calls, setCalls] = useState<RecentCall[] | null>(null);
  const [now] = useState(() => Date.now());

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
    LauncherKit?.getRecentCallsAsync(3000)
      .then((all) => alive && setCalls(all.filter((c) => keys.has(keyOf(c.number)))))
      .catch(() => alive && setCalls([]));
    return () => {
      alive = false;
    };
  }, [keys]);

  const sections = useMemo(() => {
    const out: { title: string; data: RecentCall[] }[] = [];
    for (const c of calls ?? []) {
      const title = dayTitle(c.date, now);
      const last = out[out.length - 1];
      if (last?.title === title) last.data.push(c);
      else out.push({ title, data: [c] });
    }
    return out;
  }, [calls, now]);

  const name = target.name || target.numbers[0]?.number || 'Unknown';
  const missed = (calls ?? []).filter((c) => c.type === 'missed').length;

  return (
    <View style={styles.fill}>
      <SectionList
        sections={sections}
        keyExtractor={(c) => c.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 130 }}
        ListHeaderComponent={
          <View style={{ paddingTop: insets.top + 6 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={onBack}
              hitSlop={12}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
            >
              <Ionicons name="chevron-back" size={24} color="#64D2FF" />
              <Text style={styles.backText}>Back</Text>
            </Pressable>

            <View style={styles.head}>
              <View style={[styles.avatar, { backgroundColor: avatarColor(name) }]}>
                <Text style={styles.avatarText}>{initials(name)}</Text>
              </View>
              <Text style={styles.name} numberOfLines={2}>
                {name}
              </Text>
              {calls && (
                <Text style={styles.summary}>
                  {calls.length === 0
                    ? 'No calls yet'
                    : `${calls.length} ${calls.length === 1 ? 'call' : 'calls'}${missed ? ` · ${missed} missed` : ''}`}
                </Text>
              )}
            </View>

            <Glass radius={20} style={styles.numbers}>
              {target.numbers.map((n, i) => (
                <Pressable
                  key={n.number}
                  accessibilityRole="button"
                  accessibilityLabel={`Call ${n.number}`}
                  onPress={() => placeCall(n.number)}
                  style={({ pressed }) => [styles.numberRow, i > 0 && styles.divider, pressed && styles.rowPressed]}
                >
                  <View style={styles.numberText}>
                    <Text style={styles.numberLabel}>{n.label || 'phone'}</Text>
                    <Text style={styles.number}>{n.number}</Text>
                  </View>
                  <View style={styles.callButton}>
                    <Ionicons name="call" size={18} color="#FFFFFF" />
                  </View>
                </Pressable>
              ))}
            </Glass>
          </View>
        }
        ListEmptyComponent={calls ? <Text style={styles.empty}>No calls with {name} yet.</Text> : undefined}
        renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title}</Text>}
        renderItem={({ item }) => {
          const kind = KIND[item.type];
          return (
            <View style={styles.callRow}>
              <Ionicons name={kind.icon} size={22} color={kind.color} />
              <View style={styles.callText}>
                <Text style={[styles.callTitle, item.type === 'missed' && { color: RED }]}>{kind.label}</Text>
                <Text style={styles.callSub}>
                  {detailOf(item)}
                  {target.numbers.length > 1 ? ` · ${item.number}` : ''}
                </Text>
              </View>
              <Text style={styles.callTime}>
                {new Date(item.date).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
              </Text>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pressed: { opacity: 0.6 },
  back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingLeft: 10, paddingVertical: 6 },
  backText: { color: '#64D2FF', fontSize: 17 },
  head: { alignItems: 'center', paddingHorizontal: 24, paddingTop: 8, paddingBottom: 18, gap: 6 },
  avatar: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  avatarText: { color: '#FFFFFF', fontSize: 32, fontWeight: '600' },
  name: { color: '#FFFFFF', fontSize: 28, fontWeight: '700', textAlign: 'center' },
  summary: { color: MUTED, fontSize: 15 },
  numbers: { marginHorizontal: 16, marginBottom: 6 },
  numberRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  rowPressed: { backgroundColor: 'rgba(255,255,255,0.08)' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.18)' },
  numberText: { flex: 1 },
  numberLabel: { color: MUTED, fontSize: 13 },
  number: { color: '#FFFFFF', fontSize: 18, marginTop: 1 },
  callButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' },
  sectionHeader: { color: MUTED, fontSize: 13, fontWeight: '600', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 },
  callRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 10 },
  callText: { flex: 1, minWidth: 0 },
  callTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '500' },
  callSub: { color: MUTED, fontSize: 13.5, marginTop: 1 },
  callTime: { color: MUTED, fontSize: 14 },
  empty: { color: MUTED, fontSize: 15, textAlign: 'center', paddingHorizontal: 40, paddingTop: 40 },
});
