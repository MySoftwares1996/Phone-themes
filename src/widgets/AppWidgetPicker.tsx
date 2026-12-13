import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { LauncherKit, type WidgetProvider } from '../../modules/launcher-kit';
import { Glass } from '../components/Glass';
import { useAppIcon } from '../components/InstalledAppIcon';
import { canHostWidgets } from './HostedWidget';
import type { WidgetSize } from './widgetLayout';

const TEXT = '#FFFFFF';
const MUTED = 'rgba(255,255,255,0.7)';
const SIZES: WidgetSize[] = ['small', 'medium', 'large'];
const SIZE_LABEL: Record<WidgetSize, string> = { small: 'Small', medium: 'Medium', large: 'Large' };

/** The size on the widgets page that best fits what the widget needs (small widgets are about 170 dp square). */
export function sizeForProvider(p: WidgetProvider): WidgetSize {
  if (p.minWidth <= 180 && p.minHeight <= 180) return 'small';
  if (p.minHeight <= 180) return 'medium';
  return 'large';
}

function AppIcon({ packageName }: { packageName: string }) {
  const uri = useAppIcon(packageName, 'original', '#FFFFFF', 0.22);
  return uri ? <Image source={{ uri }} style={styles.appIcon} /> : <View style={[styles.appIcon, styles.iconEmpty]} />;
}

/** The widget's own picture, loaded when its card is shown. */
function Preview({ provider }: { provider: string }) {
  const [uri, setUri] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    LauncherKit?.getWidgetPreviewAsync?.(provider)
      .then((u) => !cancelled && setUri(u))
      .catch(() => !cancelled && setUri(null));
    return () => {
      cancelled = true;
    };
  }, [provider]);
  if (uri === undefined) return <ActivityIndicator color={MUTED} style={styles.preview} />;
  if (!uri) return <Ionicons name="apps" size={40} color={MUTED} style={styles.previewIcon} />;
  return <Image source={{ uri }} style={styles.preview} resizeMode="contain" />;
}

function ProviderCard({
  p,
  fits,
  onAdd,
}: {
  p: WidgetProvider;
  fits: (size: WidgetSize) => boolean;
  onAdd: (p: WidgetProvider, size: WidgetSize) => Promise<void>;
}) {
  const [size, setSize] = useState<WidgetSize>(() => sizeForProvider(p));
  const [busy, setBusy] = useState(false);
  const ok = fits(size);
  return (
    <View style={styles.card}>
      <Preview provider={p.provider} />
      <Text style={styles.cardTitle} numberOfLines={2}>
        {p.label}
      </Text>
      <View style={styles.segmented}>
        {SIZES.map((s) => (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityState={{ selected: s === size }}
            onPress={() => setSize(s)}
            style={[styles.segment, s === size && styles.segmentOn]}
          >
            <Text style={[styles.segmentText, s === size && styles.segmentTextOn]}>{SIZE_LABEL[s]}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add ${p.label}`}
        disabled={!ok || busy}
        onPress={async () => {
          setBusy(true);
          await onAdd(p, size);
          setBusy(false);
        }}
        style={({ pressed }) => [styles.addButton, (!ok || busy) && styles.addButtonOff, pressed && styles.pressed]}
      >
        {busy ? (
          <ActivityIndicator color="#0B1B2B" />
        ) : (
          <>
            <Ionicons name={ok ? 'add-circle' : 'alert-circle'} size={18} color={ok ? '#0B1B2B' : MUTED} />
            <Text style={[styles.addText, !ok && styles.addTextOff]}>{ok ? 'Add widget' : 'No space — remove one first'}</Text>
          </>
        )}
      </Pressable>
      {p.configurable && <Text style={styles.note}>The app asks a few things about the widget first.</Text>}
    </View>
  );
}

/**
 * "Widgets from your apps" in the widget gallery: every app that offers home screen widgets, with a search.
 * Tap an app to see its widgets. Adding one asks Android once to allow that app's widgets.
 */
export function AppWidgetPicker({
  visible,
  fits,
  onAdded,
}: {
  visible: boolean;
  fits: (size: WidgetSize) => boolean;
  /** The widget was allowed and set up: put it on the page. */
  onAdded: (hostId: number, provider: string, label: string, size: WidgetSize) => void;
}) {
  const [providers, setProviders] = useState<WidgetProvider[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [failed, setFailed] = useState(false);
  const supported = canHostWidgets();

  useEffect(() => {
    if (!visible || !supported) return;
    const t = setTimeout(() => {
      try {
        setProviders(LauncherKit?.getWidgetProviders?.() ?? []);
      } catch {
        setProviders([]);
      }
    }, 0);
    return () => clearTimeout(t);
  }, [visible, supported]);

  const apps = useMemo(() => {
    const q = query.trim().toLowerCase();
    const groups = new Map<string, { packageName: string; appLabel: string; items: WidgetProvider[] }>();
    for (const p of providers ?? []) {
      if (q && !p.appLabel.toLowerCase().includes(q) && !p.label.toLowerCase().includes(q)) continue;
      const g = groups.get(p.packageName) ?? { packageName: p.packageName, appLabel: p.appLabel, items: [] };
      g.items.push(p);
      groups.set(p.packageName, g);
    }
    return [...groups.values()];
  }, [providers, query]);

  if (!supported) {
    return (
      <Glass radius={28} intensity={0.9} style={styles.box}>
        <Text style={styles.title}>Widgets from your apps</Text>
        <Text style={styles.sub}>Needs the newest app update (a new APK), then your apps&apos; own widgets show here.</Text>
      </Glass>
    );
  }

  const add = async (p: WidgetProvider, size: WidgetSize) => {
    setFailed(false);
    try {
      const id = (await LauncherKit?.addHostedWidgetAsync?.(p.provider)) ?? -1;
      if (id >= 0) onAdded(id, p.provider, p.label, size);
      else setFailed(true);
    } catch {
      setFailed(true);
    }
  };

  return (
    <Glass radius={28} intensity={0.9} style={styles.box}>
      <Text style={styles.title}>Widgets from your apps</Text>
      <Text style={styles.sub}>Real widgets drawn by the apps themselves. Android asks you once to allow each app.</Text>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search apps"
        placeholderTextColor="rgba(255,255,255,0.45)"
        autoCorrect={false}
        style={styles.search}
      />
      {failed && <Text style={styles.failed}>The widget wasn&apos;t added (not allowed, or its setup was closed).</Text>}
      {providers === null ? (
        <ActivityIndicator color={MUTED} />
      ) : apps.length === 0 ? (
        <Text style={styles.sub}>{query ? 'No app matches.' : 'None of your apps offer widgets.'}</Text>
      ) : (
        apps.map((g) => {
          const expanded = open === g.packageName;
          return (
            <View key={g.packageName}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => setOpen(expanded ? null : g.packageName)}
                style={({ pressed }) => [styles.appRow, pressed && styles.pressed]}
              >
                <AppIcon packageName={g.packageName} />
                <View style={styles.flex}>
                  <Text style={styles.appName} numberOfLines={1}>
                    {g.appLabel}
                  </Text>
                  <Text style={styles.count}>
                    {g.items.length} widget{g.items.length === 1 ? '' : 's'}
                  </Text>
                </View>
                <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={MUTED} />
              </Pressable>
              {expanded && (
                <View style={styles.cards}>
                  {g.items.map((p) => (
                    <ProviderCard key={p.provider} p={p} fits={fits} onAdd={add} />
                  ))}
                </View>
              )}
            </View>
          );
        })
      )}
    </Glass>
  );
}

const styles = StyleSheet.create({
  box: { padding: 16, gap: 12 },
  title: { color: TEXT, fontSize: 17, fontWeight: '700' },
  sub: { color: MUTED, fontSize: 13 },
  failed: { color: '#FF9F0A', fontSize: 13 },
  search: {
    color: TEXT,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  appRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  appIcon: { width: 40, height: 40, borderRadius: 10 },
  iconEmpty: { backgroundColor: 'rgba(255,255,255,0.15)' },
  appName: { color: TEXT, fontSize: 15, fontWeight: '600' },
  count: { color: MUTED, fontSize: 12.5 },
  flex: { flex: 1, minWidth: 0 },
  cards: { gap: 12, paddingVertical: 8 },
  card: { borderRadius: 20, padding: 14, gap: 10, backgroundColor: 'rgba(255,255,255,0.07)' },
  preview: { alignSelf: 'center', width: '100%', height: 140 },
  previewIcon: { alignSelf: 'center', marginVertical: 30 },
  cardTitle: { color: TEXT, fontSize: 15, fontWeight: '600' },
  segmented: { flexDirection: 'row', borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)', padding: 3 },
  segment: { flex: 1, paddingVertical: 7, borderRadius: 9, alignItems: 'center' },
  segmentOn: { backgroundColor: 'rgba(255,255,255,0.9)' },
  segmentText: { color: MUTED, fontSize: 13, fontWeight: '600' },
  segmentTextOn: { color: '#0B1B2B' },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
  },
  addButtonOff: { backgroundColor: 'rgba(255,255,255,0.12)' },
  addText: { color: '#0B1B2B', fontSize: 15, fontWeight: '700' },
  addTextOff: { color: MUTED },
  note: { color: MUTED, fontSize: 12 },
  pressed: { opacity: 0.85 },
});
