import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { ease } from '../../design/ease';
import { SOFT_SCROLL } from '../../design/softScroll';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text, TextInput } from '../../design/systemFont';
import type { InstalledApp } from '../../../modules/launcher-kit';
import { dockShortcuts } from '../../apps';
import { hasDialer } from '../../dialer/native';
import { ui } from '../../design/controls';
import { useInstalledApps } from '../../hooks/useInstalledApps';
import { ink, themed } from '../../pixel/md';
import { EditorModal } from '../../widgets/parts/shared';
import { useAppIcon } from '../InstalledAppIcon';
import { Slider } from '../Slider';

import { space } from '../../design/tokens';
import { CORNER, DOCK_SLOTS, DRAWER_VIEWS, FONT_CHOICES, GRID_COLUMNS, GRID_ROWS, ICON_SHAPES, ICON_SIZES, WIDGET_STYLES, WORK_FROM, WORK_TO, type HomeOptions } from '../../settings/homeOptions';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { Toggle } from '../Toggle';
import { ACCENT, Card, FILL, Heading, INK, Row, styles, CARD } from './ui';

const VIEW_NAMES: Record<HomeOptions['drawerView'], string> = { all: 'All apps', library: 'App Library' };
const SHAPE_NAMES: Record<HomeOptions['iconShape'], string> = { system: 'System', circle: 'Circle', rounded: 'Rounded', squircle: 'Squircle', square: 'Square' };
const SIZE_NAMES: Record<HomeOptions['iconSize'], string> = { small: 'Small', medium: 'Medium', large: 'Large' };
const DOT = { small: 0.55, medium: 0.7, large: 0.85 } as const;

const STYLE_NAMES: Record<HomeOptions['widgetStyle'], string> = { glass: 'Glass', solid: 'Solid', clear: 'Clear' };
const FONT_NAMES: Record<HomeOptions['font'], string> = { phone: 'Phone', narrow: 'Narrow', classic: 'Classic', typewriter: 'Typewriter', casual: 'Casual' };
const FONT_FAMILIES: Record<HomeOptions['font'], string> = { phone: 'sans-serif', narrow: 'sans-serif-condensed', classic: 'serif', typewriter: 'monospace', casual: 'casual' };
const PLACES = ['First', 'Second', 'Third', 'Fourth'];

type Item = 'drawer' | 'grid' | 'icons' | 'shape' | 'size' | 'style' | 'font';

function PickRow({ app, onPick, ticked }: { app: InstalledApp; onPick: () => void; ticked?: boolean }) {
  const icon = useAppIcon(app.packageName, CORNER.rounded);
  return (
    <Pressable
      accessibilityRole={ticked === undefined ? 'button' : 'checkbox'}
      accessibilityState={ticked === undefined ? undefined : { checked: ticked }}
      accessibilityLabel={app.label}
      onPress={onPick}
      style={local.pick}
    >
      {icon ? <Image source={{ uri: icon }} style={local.pickIcon} /> : <View style={local.pickIcon} />}
      <Text numberOfLines={1} style={[ui.item, local.pickName]}>
        {app.label}
      </Text>
      {ticked !== undefined && <Ionicons name={ticked ? 'checkbox' : 'square-outline'} size={22} color={ink.text} />}
    </Pressable>
  );
}

/** Which app each of the bottom icons opens. */
function BottomIcons() {
  const { settings, update } = useLauncherSettings();
  const { apps, defaults } = useInstalledApps();
  const [slot, setSlot] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const find = (pkg?: string | null) => (pkg ? apps.find((a) => a.packageName === pkg) : undefined);
  const choose = (pkg: string) => {
    const dock = Array.from({ length: DOCK_SLOTS }, (_, i) => (i === slot ? pkg : (settings.dock[i] ?? '')));
    update({ dock });
    setSlot(null);
  };
  const wanted = query.trim().toLowerCase();
  return (
    <>
      <Card>
        {dockShortcuts.map((s, i) => {
          const chosen = find(settings.dock[i]);
          return (
            <Row
              key={s.key}
              title={`${PLACES[i]} icon`}
              value={chosen?.label ?? (s.key === 'phone' && hasDialer && settings.dialer ? 'Built-in Dialer' : find(defaults[s.key])?.label ?? s.label)}
              chevron
              onPress={() => {
                setQuery('');
                setSlot(i);
              }}
            />
          );
        })}
      </Card>
      <EditorModal visible={slot !== null} title={slot === null ? '' : `${PLACES[slot]} icon`} onClose={() => setSlot(null)}>
        <TextInput
          accessibilityLabel="Find an app"
          value={query}
          onChangeText={setQuery}
          placeholder="Find an app"
          placeholderTextColor={ink.muted}
          style={ui.field}
        />
        <ScrollView {...SOFT_SCROLL} style={local.picks} keyboardShouldPersistTaps="handled">
          {!wanted && (
            <Pressable accessibilityRole="button" onPress={() => choose('')} style={local.pick}>
              <View style={local.pickIcon}>
                <Ionicons name="refresh" size={22} color={ink.text} />
              </View>
              <Text style={[ui.item, local.pickName]}>{slot === null ? '' : dockShortcuts[slot].key === 'phone' && hasDialer && settings.dialer ? 'Built-in Dialer' : `Phone's ${dockShortcuts[slot].label.toLowerCase()} app`}</Text>
            </Pressable>
          )}
          {apps
            .filter((a) => a.label.toLowerCase().includes(wanted))
            .map((a) => (
              <PickRow key={a.packageName} app={a} onPick={() => choose(a.packageName)} />
            ))}
        </ScrollView>
      </EditorModal>
    </>
  );
}

/** Which apps are kept out of the app drawer and search. */
function HiddenApps() {
  const { settings, update } = useLauncherSettings();
  const { apps } = useInstalledApps();
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const wanted = query.trim().toLowerCase();
  const count = apps.filter((a) => settings.hidden.includes(a.packageName)).length;
  const flip = (pkg: string) =>
    update({ hidden: settings.hidden.includes(pkg) ? settings.hidden.filter((p) => p !== pkg) : [...settings.hidden, pkg] });
  return (
    <>
      <Card>
        <Row
          title="Hide apps"
          value={count === 0 ? 'None' : String(count)}
          chevron
          onPress={() => {
            setQuery('');
            setPicking(true);
          }}
        />
      </Card>
      <EditorModal visible={picking} title="Hide apps" onClose={() => setPicking(false)}>
        <Text style={ui.body}>Ticked apps are left out of the app drawer and search. They stay on the phone.</Text>
        <TextInput
          accessibilityLabel="Find an app to hide"
          value={query}
          onChangeText={setQuery}
          placeholder="Find an app"
          placeholderTextColor={ink.muted}
          style={ui.field}
        />
        <ScrollView {...SOFT_SCROLL} style={local.picks} keyboardShouldPersistTaps="handled">
          {apps
            .filter((a) => a.label.toLowerCase().includes(wanted))
            .map((a) => (
              <PickRow key={a.packageName} app={a} ticked={settings.hidden.includes(a.packageName)} onPick={() => flip(a.packageName)} />
            ))}
        </ScrollView>
      </EditorModal>
    </>
  );
}

/** One choice out of a few, side by side. */
export function Chips<T extends string | number>({
  options,
  value,
  onChange,
  label = (v: T) => String(v),
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  label?: (v: T) => string;
}) {
  return (
    <View style={local.chips}>
      {options.map((o) => (
        <Pressable
          key={String(o)}
          accessibilityRole="button"
          accessibilityState={{ selected: o === value }}
          onPress={() => onChange(o)}
          style={[local.chip, o === value && local.chipOn]}
        >
          <Text numberOfLines={1} style={[local.chipText, o === value && local.chipTextOn]}>
            {label(o)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A small picture of the app grid with the chosen rows, columns, shape and size. */
function Grid({ columns, rows, shape, size }: Pick<HomeOptions, 'columns' | 'rows'> & { shape: HomeOptions['iconShape']; size: HomeOptions['iconSize'] }) {
  const cell = 18;
  const dot = cell * DOT[size];
  return (
    <View accessibilityLabel={`Preview: ${columns} by ${rows}`} style={[local.phone, { width: columns * cell + 16 }]}>
      {Array.from({ length: columns * rows }, (_, i) => (
        <View key={i} style={{ width: cell, height: cell, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: dot, height: dot, borderRadius: dot * CORNER[shape], backgroundColor: '#8E8E93' }} />
        </View>
      ))}
    </View>
  );
}

/** Settings → Home screen: grouped cards; tapping a row shows its choices under it. */
export function HomeScreenSettings() {
  const { settings, update } = useLauncherSettings();
  const [open, setOpen] = useState<Item | null>(null);

  const item = (id: Item, title: string, value: string, choices: ReactNode) => (
    <View>
      <Row
        title={title}
        onPress={() => {
          ease();
          setOpen(open === id ? null : id);
        }}
        value={value}
        chevron
      />
      {open === id && <View style={local.choices}>{choices}</View>}
    </View>
  );

  return (
    <>
      <Grid columns={settings.columns} rows={settings.rows} shape={settings.iconShape} size={settings.iconSize} />
      <Heading>Apps</Heading>
      <Card>
        {item(
          'drawer',
          'App drawer',
          VIEW_NAMES[settings.drawerView],
          <Chips options={DRAWER_VIEWS} value={settings.drawerView} onChange={(drawerView) => update({ drawerView })} label={(v) => VIEW_NAMES[v]} />,
        )}
        {item(
          'grid',
          'Rows and columns',
          // The App Library has its own layout of groups: say which view these change.
          settings.drawerView === 'library' ? 'All apps view only' : `${settings.columns} × ${settings.rows}`,
          <>
            {settings.drawerView === 'library' && (
              <Text style={styles.rowSubtitle}>The App Library keeps two groups in a row. These change the “All apps” view.</Text>
            )}
            <Text style={styles.rowSubtitle}>Apps in each row</Text>
            <Chips options={GRID_COLUMNS} value={settings.columns} onChange={(columns) => update({ columns })} />
            <Text style={styles.rowSubtitle}>Rows on one screen</Text>
            <Chips options={GRID_ROWS} value={settings.rows} onChange={(rows) => update({ rows })} />
          </>,
        )}
        <Row
          title="Suggestions"
          subtitle="Your recent apps, in the app drawer and search"
          right={
            <Toggle label="Suggestions" value={settings.suggestions} onValueChange={(suggestions) => update({ suggestions })} />
          }
        />
        <Row
          title="Recent apps"
          subtitle="Swipe up and hold on the home screen"
          right={<Toggle label="Recent apps" value={settings.recentApps} onValueChange={(recentApps) => update({ recentApps })} />}
        />
      </Card>
      <Heading>Icons</Heading>
      <Card>
        {item(
          'icons',
          'App icons',
          settings.themedIcons ? 'Themed colour' : 'Original',
          <Chips
            options={['Original', 'Themed colour'] as const}
            value={settings.themedIcons ? 'Themed colour' : 'Original'}
            onChange={(v) => update({ themedIcons: v === 'Themed colour' })}
          />,
        )}
        {item(
          'shape',
          'Icon shape',
          SHAPE_NAMES[settings.iconShape],
          <View style={local.shapes}>
            {ICON_SHAPES.map((shape) => (
              <Pressable
                key={shape}
                accessibilityRole="button"
                accessibilityLabel={SHAPE_NAMES[shape]}
                accessibilityState={{ selected: settings.iconShape === shape }}
                onPress={() => update({ iconShape: shape })}
                style={[local.shapeBox, settings.iconShape === shape && { borderColor: INK }]}
              >
                {shape === 'system' ? (
                  <View style={[local.shape, local.system]}>
                    <Ionicons name="phone-portrait-outline" size={22} color="#FFFFFF" />
                  </View>
                ) : (
                  <View style={[local.shape, { borderRadius: CORNER[shape] * 40 }]} />
                )}
              </Pressable>
            ))}
          </View>,
        )}
        {item(
          'size',
          'Icon size',
          SIZE_NAMES[settings.iconSize],
          <Chips options={ICON_SIZES} value={settings.iconSize} onChange={(iconSize) => update({ iconSize })} label={(v) => SIZE_NAMES[v]} />,
        )}
      </Card>
      <Heading>Hidden apps</Heading>
      <HiddenApps />
      <Heading>Bottom icons</Heading>
      <BottomIcons />
      <Heading>Look</Heading>
      <Card>
        {item(
          'style',
          'Widget style',
          STYLE_NAMES[settings.widgetStyle],
          <>
            <Chips options={WIDGET_STYLES} value={settings.widgetStyle} onChange={(widgetStyle) => update({ widgetStyle })} label={(v) => STYLE_NAMES[v]} />
            {settings.widgetStyle === 'glass' && (
              <>
                <Text style={styles.rowSubtitle}>How dark the glass is</Text>
                <Slider
                  accessibilityLabel="How dark the glass is"
                  value={settings.widgetShade}
                  onChange={(v) => update({ widgetShade: Math.round(v * 100) / 100 })}
                  icon={() => <Ionicons name="contrast" size={20} color={INK} />}
                  trackColor={FILL}
                  fillColor={ACCENT}
                  style={local.shade}
                />
              </>
            )}
          </>,
        )}
        {item(
          'font',
          'Font',
          FONT_NAMES[settings.font],
          <View>
            {FONT_CHOICES.map((font) => (
              <Pressable
                key={font}
                accessibilityRole="button"
                accessibilityLabel={`${FONT_NAMES[font]} font`}
                accessibilityState={{ selected: settings.font === font }}
                onPress={() => update({ font })}
                style={local.font}
              >
                <Text style={[local.fontName, { fontFamily: FONT_FAMILIES[font] }]}>{FONT_NAMES[font]} · Phone Themes 123</Text>
                {settings.font === font && <Ionicons name="checkmark" size={20} color={ACCENT} />}
              </Pressable>
            ))}
          </View>,
        )}
      </Card>
      <Heading>Work screen</Heading>
      <Card>
        <Row
          title="Work screen"
          subtitle="Shows your second home screen in work hours"
          right={<Toggle label="Work screen" value={settings.workScreen} onValueChange={(workScreen) => update({ workScreen })} />}
        />
        {settings.workScreen && (
          <View style={local.choices}>
            <Text style={styles.rowSubtitle}>From</Text>
            <Chips options={WORK_FROM} value={settings.workFrom} onChange={(workFrom) => update({ workFrom })} label={(h) => `${h} AM`} />
            <Text style={styles.rowSubtitle}>To</Text>
            <Chips options={WORK_TO} value={settings.workTo} onChange={(workTo) => update({ workTo })} label={(h) => `${h - 12} PM`} />
          </View>
        )}
        {settings.workScreen && (
          <Row
            title="Saturday too"
            right={<Toggle label="Saturday too" value={settings.workSaturday} onValueChange={(workSaturday) => update({ workSaturday })} />}
          />
        )}
      </Card>
      <Heading>Calls</Heading>
      <Card>
        <Row
          title="Ask before calling"
          subtitle="For a tap on a favourite or a recent call"
          right={
            <Toggle label="Ask before calling" value={settings.askBeforeCalling} onValueChange={(askBeforeCalling) => update({ askBeforeCalling })} />
          }
        />
      </Card>
      <Heading>Search</Heading>
      <Card>
        <Row
          title="Search bar"
          subtitle="A Search button above the bottom icons, and in the app drawer"
          right={
            <Toggle label="Search bar" value={settings.searchBar} onValueChange={(searchBar) => update({ searchBar })} />
          }
        />
      </Card>
    </>
  );
}

const local = themed(() => ({
  phone: { alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', padding: 7, borderRadius: 14, backgroundColor: '#FFFFFF' },
  choices: { gap: space.sm, paddingBottom: space.lg },
  chips: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 25, backgroundColor: FILL },
  chip: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  chipOn: { backgroundColor: CARD, boxShadow: '0px 1px 4px rgba(0,0,0,0.15)' },
  chipText: { color: INK, fontSize: 13, fontWeight: '600' },
  chipTextOn: { fontWeight: '800' },
  shapes: { flexDirection: 'row', justifyContent: 'space-between' },
  shapeBox: { padding: space.sm, borderWidth: 2, borderColor: 'transparent', borderRadius: 16 },
  shape: { width: 40, height: 40, backgroundColor: '#8E8E93' },
  system: { borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  shade: { height: 44, borderRadius: 22 },
  font: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  fontName: { color: INK, fontSize: 16, flexShrink: 1 },
  picks: { maxHeight: 320 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  pickIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  pickName: { flex: 1 },
}));
