import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, TextInput, View } from 'react-native';

import { LauncherKit, type WidgetProvider } from '../../modules/launcher-kit';
import { Segmented } from '../components/Segmented';
import { signal, ui } from '../design/controls';
import { ink, md, themed, useLightScheme } from '../pixel/md';
import { useAppIcon } from '../components/InstalledAppIcon';
import { canHostWidgets } from './HostedWidget';
import type { WidgetSize } from './widgetLayout';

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
  if (uri === undefined) return <ActivityIndicator color={ink.muted} style={styles.preview} />;
  if (!uri) return <Ionicons name="apps" size={40} color={ink.muted} style={styles.previewIcon} />;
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
      <Text style={ui.item} numberOfLines={2}>
        {p.label}
      </Text>
      <Segmented options={SIZES} value={size} label={(v) => SIZE_LABEL[v]} onChange={setSize} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add ${p.label}`}
        disabled={!ok || busy}
        onPress={async () => {
          setBusy(true);
          await onAdd(p, size);
          setBusy(false);
        }}
        style={({ pressed }) => [ui.button, (!ok || busy) && ui.quietButton, pressed && styles.pressed]}
      >
        {busy ? (
          <ActivityIndicator color={md.primary} />
        ) : (
          <>
            <Ionicons name={ok ? 'add-circle' : 'alert-circle'} size={18} color={ok ? md.onPrimary : ink.muted} />
            <Text style={[ui.buttonText, !ok && { color: ink.muted }]}>{ok ? 'Add widget' : 'No space — remove one first'}</Text>
          </>
        )}
      </Pressable>
      {p.configurable && <Text style={ui.body}>The app asks a few things about the widget first.</Text>}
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
  useLightScheme(); // redraw when the light or dark scheme changes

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
      <View style={[ui.card, styles.box]}>
        <Text style={ui.title}>Widgets from your apps</Text>
        <Text style={ui.body}>Needs the newest app update (a new APK), then your apps&apos; own widgets show here.</Text>
      </View>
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
    <View style={[ui.card, styles.box]}>
      <Text style={ui.title}>Widgets from your apps</Text>
      <Text style={ui.body}>Real widgets drawn by the apps themselves. Android asks you once to allow each app.</Text>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search apps"
        placeholderTextColor={ink.muted}
        autoCorrect={false}
        style={ui.field}
      />
      {failed && <Text style={[ui.body, { color: signal.warn }]}>The widget wasn&apos;t added (not allowed, or its setup was closed).</Text>}
      {providers === null ? (
        <ActivityIndicator color={ink.muted} />
      ) : apps.length === 0 ? (
        <Text style={ui.body}>{query ? 'No app matches.' : 'None of your apps offer widgets.'}</Text>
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
                  <Text style={ui.item} numberOfLines={1}>
                    {g.appLabel}
                  </Text>
                  <Text style={ui.body}>
                    {g.items.length} widget{g.items.length === 1 ? '' : 's'}
                  </Text>
                </View>
                <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={ink.muted} />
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
    </View>
  );
}

const styles = themed(() => ({
  box: { padding: 16, gap: 12 },
  appRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  appIcon: { width: 40, height: 40, borderRadius: 12 },
  iconEmpty: { backgroundColor: ink.a(0.12) },
  flex: { flex: 1, minWidth: 0 },
  cards: { gap: 12, paddingVertical: 8 },
  card: { borderRadius: 20, padding: 16, gap: 12, backgroundColor: ink.a(0.06) },
  preview: { alignSelf: 'center', width: '100%', height: 140 },
  previewIcon: { alignSelf: 'center', marginVertical: 30 },
  pressed: { opacity: 0.85 },
}));
