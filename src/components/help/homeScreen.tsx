import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Text } from '../../design/systemFont';

import { space } from '../../design/tokens';
import { CORNER, DRAWER_VIEWS, GRID_COLUMNS, GRID_ROWS, ICON_SHAPES, ICON_SIZES, type HomeOptions } from '../../settings/homeOptions';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { ACCENT, Card, Heading, Row, styles } from './ui';

const VIEW_NAMES: Record<HomeOptions['drawerView'], string> = { all: 'All apps', library: 'App Library' };
const SHAPE_NAMES: Record<HomeOptions['iconShape'], string> = { circle: 'Circle', rounded: 'Rounded', squircle: 'Squircle', square: 'Square' };
const SIZE_NAMES: Record<HomeOptions['iconSize'], string> = { small: 'Small', medium: 'Medium', large: 'Large' };
const DOT = { small: 0.55, medium: 0.7, large: 0.85 } as const;

type Item = 'drawer' | 'grid' | 'icons' | 'shape' | 'size';

/** One choice out of a few, side by side, in the glass look. */
function Chips<T extends string | number>({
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
          <Text numberOfLines={1} style={local.chipText}>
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
          <View style={{ width: dot, height: dot, borderRadius: dot * CORNER[shape], backgroundColor: 'rgba(255,255,255,0.7)' }} />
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
      <Row title={title} onPress={() => setOpen(open === id ? null : id)} right={<Text style={styles.value}>{value}</Text>} chevron />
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
          `${settings.columns} × ${settings.rows}`,
          <>
            <Text style={styles.rowSubtitle}>Apps in each row</Text>
            <Chips options={GRID_COLUMNS} value={settings.columns} onChange={(columns) => update({ columns })} />
            <Text style={styles.rowSubtitle}>Rows on one screen</Text>
            <Chips options={GRID_ROWS} value={settings.rows} onChange={(rows) => update({ rows })} />
          </>,
        )}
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
                style={[local.shapeBox, settings.iconShape === shape && { borderColor: ACCENT }]}
              >
                <View style={[local.shape, { borderRadius: CORNER[shape] * 40 }]} />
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
      <Heading>Search</Heading>
      <Card>
        <Row
          title="Search bar"
          subtitle="Above the bottom icons: apps and the web"
          right={
            <Switch
              accessibilityLabel="Search bar"
              value={settings.searchBar}
              onValueChange={(searchBar) => update({ searchBar })}
              trackColor={{ true: ACCENT, false: 'rgba(255,255,255,0.25)' }}
              thumbColor="#FFFFFF"
            />
          }
        />
      </Card>
    </>
  );
}

const local = StyleSheet.create({
  phone: { alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', padding: 7, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.11)' },
  choices: { gap: space.sm, paddingBottom: space.lg },
  chips: { flexDirection: 'row', gap: space.sm },
  chip: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 2, borderColor: 'transparent', backgroundColor: 'rgba(255,255,255,0.1)' },
  chipOn: { borderColor: ACCENT, backgroundColor: 'rgba(139,123,255,0.3)' },
  chipText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  shapes: { flexDirection: 'row', justifyContent: 'space-between' },
  shapeBox: { padding: space.sm, borderWidth: 2, borderColor: 'transparent', borderRadius: 16 },
  shape: { width: 40, height: 40, backgroundColor: '#FFFFFF' },
});
