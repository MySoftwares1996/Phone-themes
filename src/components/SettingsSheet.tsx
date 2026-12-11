import { useEffect, useState } from 'react';
import { AppState, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LauncherKit, type IconStyle } from '../../modules/launcher-kit';
import type { useEdgeTrigger } from '../hooks/useEdgeTrigger';
import type { useOtaUpdates } from '../hooks/useOtaUpdates';
import {
  COLUMN_OPTIONS,
  ROW_OPTIONS,
  useLauncherSettings,
  type HomeLayout,
  type IconSize,
  type IconSpacing,
} from '../settings/LauncherSettings';
import { useTheme } from '../theme/ThemeContext';

function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label = (v: T) => String(v),
}: {
  options: T[];
  value: T;
  onChange: (v: T) => void;
  label?: (v: T) => string;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: theme.colors.iconBackground }]}>
      {options.map((opt) => {
        const selected = opt === value;
        return (
          <Pressable
            key={String(opt)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(opt)}
            style={[styles.segment, selected && { backgroundColor: theme.colors.accent }]}
          >
            <Text style={[styles.segmentText, { color: selected ? '#0B1B2B' : theme.colors.text }]}>
              {label(opt)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const LAYOUT_TEXT: Record<HomeLayout, { label: string; hint: string }> = {
  standard: { label: 'Standard', hint: 'All your apps are arranged on the home screen pages. Swipe left and right between pages.' },
  drawer: { label: 'Drawer', hint: 'A clean home screen with your dock. Open all apps from the ⋯ button in the dock.' },
};

const ICON_STYLE_TEXT: Record<IconStyle, { label: string; hint: string }> = {
  glass: { label: 'Glass', hint: 'Clear crystal glass icons for every app, like iOS 26.' },
  colorful: { label: 'Colorful', hint: "Each app's own colors, in the theme's rounded shape." },
  tinted: { label: 'Tinted', hint: "Every icon redrawn in the theme's color." },
  original: { label: 'Original', hint: 'Icons exactly as each app ships them.' },
};

const MANUAL_TEXT = {
  idle: '',
  checking: 'Checking…',
  'up-to-date': 'You have the latest version.',
  downloaded: 'Update downloaded.',
  error: 'Could not check. Are you online?',
};

function NotificationAccessRow() {
  const theme = useTheme();
  const [granted, setGranted] = useState(() => LauncherKit?.hasNotificationAccess() ?? false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setGranted(LauncherKit?.hasNotificationAccess() ?? false);
    });
    return () => sub.remove();
  }, []);
  return (
    <View style={[styles.switchRow, styles.accessRow]}>
      <Text style={[styles.hint, styles.accessText, { color: theme.colors.textMuted }]}>
        {granted
          ? 'Notification access is on: your notifications and music show in the launcher.'
          : 'Turn on notification access to see notifications and what\'s playing.'}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => LauncherKit?.requestNotificationAccess()}
        style={({ pressed }) => [styles.accessButton, { backgroundColor: theme.colors.accent }, pressed && { opacity: 0.7 }]}
      >
        <Text style={styles.accessButtonText}>{granted ? 'Manage' : 'Turn on'}</Text>
      </Pressable>
    </View>
  );
}

function UpdatesSection({ updates }: { updates: ReturnType<typeof useOtaUpdates> }) {
  const theme = useTheme();
  const running = updates.runningUpdateDate
    ? `Update from ${updates.runningUpdateDate.toLocaleString()}`
    : 'Built-in version';

  return (
    <>
      <Text style={[styles.section, { color: theme.colors.textMuted }]}>App updates</Text>
      {updates.supported ? (
        <>
          <Text style={[styles.info, { color: theme.colors.text }]}>{running}</Text>
          <Text style={[styles.hint, { color: theme.colors.textMuted }]}>
            Channel {updates.channel ?? '–'} · runtime {(updates.runtimeVersion ?? '–').slice(0, 8)}
          </Text>
          <View style={styles.updateRow}>
            {updates.isUpdatePending ? (
              <Pressable
                accessibilityRole="button"
                onPress={updates.apply}
                style={[styles.button, { backgroundColor: theme.colors.accent }]}
              >
                <Text style={styles.buttonText}>Restart to update</Text>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                disabled={updates.busy}
                onPress={updates.checkNow}
                style={[styles.button, { backgroundColor: theme.colors.iconBackground }, updates.busy && styles.disabled]}
              >
                <Text style={[styles.buttonText, { color: theme.colors.text }]}>
                  {updates.busy ? 'Checking…' : 'Check for updates'}
                </Text>
              </Pressable>
            )}
            {updates.manual !== 'checking' && MANUAL_TEXT[updates.manual] ? (
              <Text style={[styles.hint, styles.updateStatus, { color: theme.colors.textMuted }]}>
                {MANUAL_TEXT[updates.manual]}
              </Text>
            ) : null}
          </View>
        </>
      ) : (
        <Text style={[styles.hint, { color: theme.colors.textMuted }]}>
          Over-the-air updates work in release builds of the app.
        </Text>
      )}
    </>
  );
}

export function SettingsSheet({
  visible,
  updates,
  edge,
  onClose,
}: {
  visible: boolean;
  updates: ReturnType<typeof useOtaUpdates>;
  edge: ReturnType<typeof useEdgeTrigger>;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { settings, update } = useLauncherSettings();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close settings" />
      <View style={[styles.sheet, { backgroundColor: theme.wallpaper[0] }]}>
        <SafeAreaView edges={['bottom']}>
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.header}>
              <Text style={[styles.title, { color: theme.colors.text }]}>Home screen</Text>
              <Pressable accessibilityRole="button" onPress={onClose} hitSlop={12}>
                <Text style={[styles.done, { color: theme.colors.accent }]}>Done</Text>
              </Pressable>
            </View>

            <Text style={[styles.section, { color: theme.colors.textMuted }]}>Layout</Text>
            <Segmented<HomeLayout>
              options={['standard', 'drawer']}
              value={settings.layout}
              onChange={(layout) => update({ layout })}
              label={(v) => LAYOUT_TEXT[v].label}
            />
            <Text style={[styles.hint, { color: theme.colors.textMuted }]}>{LAYOUT_TEXT[settings.layout].hint}</Text>

            <Text style={[styles.section, { color: theme.colors.textMuted }]}>Icons per row</Text>
            <Segmented options={COLUMN_OPTIONS} value={settings.columns} onChange={(columns) => update({ columns })} />

            {settings.layout === 'standard' && (
              <>
                <Text style={[styles.section, { color: theme.colors.textMuted }]}>Rows per screen</Text>
                <Segmented options={ROW_OPTIONS} value={settings.rows} onChange={(rows) => update({ rows })} />
                <Text style={[styles.hint, { color: theme.colors.textMuted }]}>
                  {settings.columns * settings.rows} apps per screen
                </Text>
              </>
            )}

            <Text style={[styles.section, { color: theme.colors.textMuted }]}>Icon size</Text>
            <Segmented<IconSize>
              options={['small', 'medium', 'large']}
              value={settings.iconSize}
              onChange={(iconSize) => update({ iconSize })}
              label={(v) => v[0].toUpperCase() + v.slice(1)}
            />

            <Text style={[styles.section, { color: theme.colors.textMuted }]}>Icon spacing</Text>
            <Segmented<IconSpacing>
              options={['compact', 'normal', 'wide']}
              value={settings.iconSpacing}
              onChange={(iconSpacing) => update({ iconSpacing })}
              label={(v) => v[0].toUpperCase() + v.slice(1)}
            />

            <Text style={[styles.section, { color: theme.colors.textMuted }]}>Icon style</Text>
            <Segmented<IconStyle>
              options={['glass', 'colorful', 'tinted', 'original']}
              value={settings.iconStyle}
              onChange={(iconStyle) => update({ iconStyle })}
              label={(v) => ICON_STYLE_TEXT[v].label}
            />
            <Text style={[styles.hint, { color: theme.colors.textMuted }]}>{ICON_STYLE_TEXT[settings.iconStyle].hint}</Text>

            {edge.supported && (
              <>
                <Text style={[styles.section, { color: theme.colors.textMuted }]}>Control &amp; notification centre</Text>
                <View style={styles.switchRow}>
                  <Text style={[styles.switchLabel, { color: theme.colors.text }]}>Open from any app</Text>
                  <Switch
                    value={edge.enabled}
                    onValueChange={edge.setEnabled}
                    trackColor={{ true: theme.colors.accent }}
                  />
                </View>
                <Text style={[styles.hint, { color: theme.colors.textMuted }]}>
                  {edge.enabled && !edge.permitted
                    ? 'Needs "Display over other apps". Tap the switch off and on to open that setting.'
                    : 'In any app, swipe down from the top-left corner for notifications, or the top-right corner for controls.'}
                </Text>
                <NotificationAccessRow />
              </>
            )}

            <UpdatesSection updates={updates} />
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchLabel: { fontSize: 16 },
  accessRow: { gap: 12, marginTop: 10 },
  accessText: { flex: 1, marginTop: 0 },
  accessButton: { paddingHorizontal: 14, height: 34, borderRadius: 17, justifyContent: 'center' },
  accessButtonText: { color: '#0B1B2B', fontWeight: '700', fontSize: 13 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '80%' },
  content: { padding: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 22, fontWeight: '600' },
  done: { fontSize: 16, fontWeight: '600' },
  section: { fontSize: 13, fontWeight: '600', textTransform: 'uppercase', marginTop: 22, marginBottom: 8 },
  segmented: { flexDirection: 'row', borderRadius: 12, padding: 3 },
  segment: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  segmentText: { fontSize: 15, fontWeight: '600' },
  hint: { fontSize: 13, marginTop: 6, lineHeight: 18 },
  info: { fontSize: 15, fontWeight: '600' },
  updateRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 12, gap: 12 },
  updateStatus: { marginTop: 0 },
  button: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 999 },
  buttonText: { color: '#0B1B2B', fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
