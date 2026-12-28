import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useReducer, useState } from 'react';
import { AppState, FlatList, Image, View } from 'react-native';
import { ease } from '../../design/ease';
import { SOFT_SCROLL } from '../../design/softScroll';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text, TextInput } from '../../design/systemFont';
import { LauncherKit, type InstalledApp } from '../../../modules/launcher-kit';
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
import { THEMES } from '../../settings/themes';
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

/** Every app on the phone: only the rows in view are drawn, with their icons. */
const PICKS = { keyExtractor: (a: InstalledApp) => a.packageName, initialNumToRender: 10, windowSize: 5, keyboardShouldPersistTaps: 'handled' } as const;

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
        <FlatList
          {...SOFT_SCROLL}
          {...PICKS}
          style={local.picks}
          ListHeaderComponent={wanted ? undefined : (
            <Pressable accessibilityRole="button" onPress={() => choose('')} style={local.pick}>
              <View style={local.pickIcon}>
                <Ionicons name="refresh" size={22} color={ink.text} />
              </View>
              <Text style={[ui.item, local.pickName]}>{slot === null ? '' : dockShortcuts[slot].key === 'phone' && hasDialer && settings.dialer ? 'Built-in Dialer' : `Phone's ${dockShortcuts[slot].label.toLowerCase()} app`}</Text>
            </Pressable>
          )}
          data={apps.filter((a) => a.label.toLowerCase().includes(wanted))}
          renderItem={({ item }) => <PickRow app={item} onPick={() => choose(item.packageName)} />}
        />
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
        <FlatList
          {...SOFT_SCROLL}
          {...PICKS}
          style={local.picks}
          data={apps.filter((a) => a.label.toLowerCase().includes(wanted))}
          extraData={settings.hidden}
          renderItem={({ item }) => <PickRow app={item} ticked={settings.hidden.includes(item.packageName)} onPick={() => flip(item.packageName)} />}
        />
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
          accessibilityLabel={label(o)}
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

/** The home screen as it will look: the theme's colours, the chosen grid, shape and size, and the bottom icons. */
function Preview({ settings }: { settings: ReturnType<typeof useLauncherSettings>['settings'] }) {
  const cell = 20;
  const { columns, rows, iconShape: shape, iconSize: size } = settings;
  const dot = cell * DOT[size];
  const icons = (count: number) =>
    Array.from({ length: count }, (_, i) => (
      <View key={i} style={{ width: cell, height: cell, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: dot, height: dot, borderRadius: dot * CORNER[shape], backgroundColor: 'rgba(255,255,255,0.88)' }} />
      </View>
    ));
  return (
    <LinearGradient accessibilityLabel={`Preview: ${columns} by ${rows}`} colors={THEMES[settings.theme].home} style={[local.phone, { width: Math.max(columns, DOCK_SLOTS) * cell + 24 }]}>
      <View style={local.phoneRow}>{icons(columns * rows)}</View>
      <View style={[local.phoneRow, local.dock]}>{icons(DOCK_SLOTS)}</View>
    </LinearGradient>
  );
}

const TABS = ['Layout', 'Icons', 'Apps', 'Look'] as const;

/** Settings → Home screen: what it looks like at the top, then its choices in four parts. */
export function HomeScreenSettings() {
  const { settings, update } = useLauncherSettings();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Layout');
  // Read afresh each time it is drawn; `look` draws it again on the way back from Android's settings.
  const [, look] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => sub.remove();
  }, []);
  const recentsNeeds = () => {
    const missing = [!LauncherKit?.hasUsageAccess?.() && 'Usage access', !LauncherKit?.isLockServiceOn() && 'Accessibility'].filter(Boolean);
    return missing.length ? `Not working yet: allow ${missing.join(' and ')}` : 'On: Usage access and Accessibility are allowed';
  };
  const toggle = (title: string, key: 'suggestions' | 'recentApps' | 'replaceRecents' | 'searchBar' | 'askBeforeCalling' | 'workScreen' | 'workSaturday', subtitle?: string) => (
    <Row title={title} subtitle={subtitle} right={<Toggle label={title} value={settings[key]} onValueChange={(v) => update({ [key]: v })} />} />
  );
  const label = (text: string) => <Text style={styles.rowSubtitle}>{text}</Text>;

  return (
    <>
      <Preview settings={settings} />
      <Chips
        options={TABS}
        value={tab}
        onChange={(t) => {
          ease();
          setTab(t);
        }}
      />
      {tab === 'Layout' && (
        <>
          <Card>
            <View style={local.choices}>
              {label('App drawer')}
              <Chips options={DRAWER_VIEWS} value={settings.drawerView} onChange={(drawerView) => update({ drawerView })} label={(v) => VIEW_NAMES[v]} />
              {/* The App Library has its own layout of groups: say which view these change. */}
              {settings.drawerView === 'library' && label('The App Library keeps two groups in a row. Rows and columns change the “All apps” view.')}
              {label('Apps in each row')}
              <Chips options={GRID_COLUMNS} value={settings.columns} onChange={(columns) => update({ columns })} />
              {label('Rows on one screen')}
              <Chips options={GRID_ROWS} value={settings.rows} onChange={(rows) => update({ rows })} />
            </View>
          </Card>
        </>
      )}
      {tab === 'Icons' && (
        <Card>
          <View style={local.choices}>
            {label('Shape')}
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
            </View>
            {label('Size')}
            <Chips options={ICON_SIZES} value={settings.iconSize} onChange={(iconSize) => update({ iconSize })} label={(v) => SIZE_NAMES[v]} />
            {label('Colour')}
            <Chips
              options={['Original', 'Themed colour'] as const}
              value={settings.themedIcons ? 'Themed colour' : 'Original'}
              onChange={(v) => update({ themedIcons: v === 'Themed colour' })}
            />
          </View>
        </Card>
      )}
      {tab === 'Apps' && (
        <>
          <Card>
            {toggle('Suggestions', 'suggestions', 'Your recent apps, in the app drawer and search')}
            {toggle('Recent apps', 'recentApps', 'Swipe up and hold on the home screen')}
            {!!LauncherKit?.setRecentsOverride && (
              <Row
                title="Replace phone's recent apps"
                subtitle={settings.replaceRecents ? recentsNeeds() : "Needs Usage access and the launcher's Accessibility service"}
                right={
                  <Toggle
                    label="Replace phone's recent apps"
                    value={settings.replaceRecents}
                    onValueChange={(on) => {
                      update({ replaceRecents: on });
                      // One permission screen at a time: turn the switch off and on again for the second.
                      if (!on) return;
                      if (!LauncherKit?.hasUsageAccess?.()) LauncherKit?.requestUsageAccess?.();
                      else if (!LauncherKit.isLockServiceOn()) LauncherKit.openLockServiceSettings();
                    }}
                  />
                }
              />
            )}
            {toggle('Search bar', 'searchBar', 'A Search button above the bottom icons, and in the app drawer')}
          </Card>
          <Heading>Hidden apps</Heading>
          <HiddenApps />
          <Heading>Bottom icons</Heading>
          <BottomIcons />
          <Heading>Work screen</Heading>
          <Card>
            {toggle('Work screen', 'workScreen', 'Shows your second home screen in work hours')}
            {settings.workScreen && (
              <View style={local.choices}>
                {label('From')}
                <Chips options={WORK_FROM} value={settings.workFrom} onChange={(workFrom) => update({ workFrom })} label={(h) => `${h} AM`} />
                {label('To')}
                <Chips options={WORK_TO} value={settings.workTo} onChange={(workTo) => update({ workTo })} label={(h) => `${h - 12} PM`} />
              </View>
            )}
            {settings.workScreen && toggle('Saturday too', 'workSaturday')}
          </Card>
          <Heading>Calls</Heading>
          <Card>{toggle('Ask before calling', 'askBeforeCalling', 'For a tap on a favourite or a recent call')}</Card>
        </>
      )}
      {tab === 'Look' && (
        <Card>
          <View style={local.choices}>
            {label('Widget style')}
            <Chips options={WIDGET_STYLES} value={settings.widgetStyle} onChange={(widgetStyle) => update({ widgetStyle })} label={(v) => STYLE_NAMES[v]} />
            {settings.widgetStyle === 'glass' && (
              <>
                {label('How dark the glass is')}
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
          </View>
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
          </View>
        </Card>
      )}
    </>
  );
}

const local = themed(() => ({
  phone: { alignSelf: 'center', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 12, gap: 14, borderRadius: 22 },
  phoneRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  dock: { alignSelf: 'stretch' },
  choices: { gap: space.sm, paddingVertical: space.md },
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
