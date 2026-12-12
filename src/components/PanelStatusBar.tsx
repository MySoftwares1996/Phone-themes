import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { AppState, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { shortTime } from './Clock';
import { BatteryIcon } from './BatteryIcon';

type Snapshot = { battery: number | null; charging: boolean; wifi: boolean; bluetooth: boolean; airplane: boolean };

function read(): Snapshot | null {
  try {
    const s = LauncherKit?.getControlStatus();
    if (!s) return null;
    return {
      battery: s.batteryLevel,
      charging: s.charging,
      wifi: s.wifi,
      bluetooth: s.bluetooth === true,
      airplane: s.airplane,
    };
  } catch {
    return null;
  }
}

/**
 * The status row of the home-screen panels: the clock on the left, and on the right Wi-Fi, Bluetooth and
 * the iOS 26 battery with its percentage. Android draws its own status bar and does not let an app restyle
 * it, so while a panel is open on the home screen that bar is hidden and this row takes its place. It
 * leaves out the mobile signal and the small notification icons, which Android keeps to itself.
 */
export function PanelStatusBar({ show }: { show: boolean }) {
  const insets = useSafeAreaInsets();
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [now, setNow] = useState(() => new Date());

  // The system bar steps aside only while the row is up.
  useEffect(() => {
    if (!show) return;
    StatusBar.setHidden(true, 'fade');
    return () => StatusBar.setHidden(false, 'fade');
  }, [show]);

  useEffect(() => {
    if (!show) return;
    const refresh = () => {
      setSnap(read());
      setNow(new Date());
    };
    const first = setTimeout(refresh, 0);
    const id = setInterval(refresh, 5000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearTimeout(first);
      clearInterval(id);
      sub.remove();
    };
  }, [show]);

  if (!show) return null;
  return (
    <View pointerEvents="none" style={[styles.row, { paddingTop: Math.max(insets.top, 24) - 8 }]}>
      <Text style={styles.time}>{shortTime(now)}</Text>
      <View style={styles.right}>
        {snap?.airplane && <Ionicons name="airplane" size={16} color="#FFFFFF" />}
        {snap?.wifi && !snap.airplane && <Ionicons name="wifi" size={17} color="#FFFFFF" />}
        {snap?.bluetooth && <Ionicons name="bluetooth" size={16} color="#FFFFFF" />}
        {snap && <BatteryIcon level={snap.battery} charging={snap.charging} height={14} color="#FFFFFF" />}
        {snap?.battery != null && <Text style={styles.percent}>{snap.battery}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 26,
    paddingBottom: 6,
  },
  time: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  percent: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', marginLeft: -2 },
});
