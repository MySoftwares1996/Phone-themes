import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { AppBadge } from '../controlcenter/Entry';
import { ago } from '../controlcenter/logic';
import { useMutedApps } from '../controlcenter/muted';
import { loadNc } from '../controlcenter/NcEdit';
import { Actions } from '../controlcenter/Now';
import { SwipeAway } from '../controlcenter/SwipeAway';
import { Appear } from '../design/Appear';
import { ui } from '../design/controls';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';
import { useNotifications } from '../hooks/useNotifications';
import { useLightScheme } from '../pixel/md';

/**
 * The newest notification, over the dock: tap to open it, its app's own buttons to act on it, swipe to clear it.
 * Calls, music and other pinned ones are left to the Notification Center, as are blocked apps altogether.
 */
export function NoticeCard() {
  useLightScheme(); // redraw when the light or dark scheme changes
  const items = useNotifications(true);
  const muted = useMutedApps();
  const [hiddenApps] = useState(() => loadNc().hidden);
  // Cleared here: gone at once, without waiting for the phone to say so.
  const [cleared, setCleared] = useState<string[]>([]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const id = (key: string, postTime: number) => `${key} ${postTime}`;
  const n = items.find((i) => i.clearable && !cleared.includes(id(i.key, i.postTime)) && !muted.some((m) => m.packageName === i.packageName));
  if (!n) return null;
  const name = n.appName ?? n.packageName;
  const hidden = hiddenApps.includes(n.packageName);
  const clear = () => {
    LauncherKit?.dismissNotification?.(n.key);
    setCleared((before) => [...before, id(n.key, n.postTime)]);
  };
  return (
    <SwipeAway key={id(n.key, n.postTime)} onClear={clear}>
      <Appear style={[ui.dialog, styles.card]}>
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Opens it. Swipe sideways to clear"
          accessibilityActions={[{ name: 'clear', label: 'Clear' }]}
          onAccessibilityAction={(e) => e.nativeEvent.actionName === 'clear' && clear()}
          onPress={() => void LauncherKit?.openNotification?.(n.key)}
          style={styles.row}
        >
          <AppBadge packageName={n.packageName} size={34} />
          <View style={styles.words}>
            <View style={styles.titleRow}>
              <Text numberOfLines={1} style={[ui.title, styles.title]}>{hidden ? name : n.title || name}</Text>
              <Text style={[ui.body, styles.small]}>{ago(n.postTime, now)}</Text>
            </View>
            {n.text && !hidden ? <Text numberOfLines={1} style={[ui.body, styles.small]}>{n.text.replace(/\s*\n\s*/g, ' ')}</Text> : null}
          </View>
        </Pressable>
        {!hidden && <Actions n={n} />}
      </Appear>
    </SwipeAway>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: space.lg, marginBottom: space.md, padding: space.md, gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  words: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, fontSize: 14 },
  small: { fontSize: 12 },
});
