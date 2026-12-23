import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Text } from '../../design/systemFont';

import { space } from '../../design/tokens';
import { ink, md, useLightScheme } from '../../pixel/md';
import { CORNER, DRAWER_VIEWS, GRID_COLUMNS, GRID_ROWS, ICON_SHAPES, ICON_SIZES, type HomeOptions } from '../../settings/homeOptions';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { Segmented } from '../Segmented';
import { Divider, Row, styles } from './ui';

const VIEW_NAMES: Record<HomeOptions['drawerView'], string> = { all: 'All apps', library: 'App Library' };
const SHAPE_NAMES: Record<HomeOptions['iconShape'], string> = { circle: 'Circle', rounded: 'Rounded', squircle: 'Squircle', square: 'Square' };
const SIZE_NAMES: Record<HomeOptions['iconSize'], string> = { small: 'Small', medium: 'Medium', large: 'Large' };

type Item = 'drawer' | 'grid' | 'icons' | 'shape' | 'size';

/** Settings → Home screen: a plain list; tapping a row shows its choices under it. */
export function HomeScreenSettings() {
  useLightScheme(); // redraw when the light or dark scheme changes
  const { settings, update } = useLauncherSettings();
  const [open, setOpen] = useState<Item | null>(null);

  const item = (id: Item, title: string, value: string, choices: ReactNode) => (
    <View>
      <Row title={title} onPress={() => setOpen(open === id ? null : id)} right={<Text style={styles.value}>{value}</Text>} chevron />
      {open === id && <View style={local.choices}>{choices}</View>}
      <Divider />
    </View>
  );

  return (
    <View>
      {item(
        'drawer',
        'App drawer',
        VIEW_NAMES[settings.drawerView],
        <Segmented options={DRAWER_VIEWS} value={settings.drawerView} onChange={(drawerView) => update({ drawerView })} label={(v) => VIEW_NAMES[v]} />,
      )}
      {item(
        'grid',
        'Rows and columns',
        `${settings.columns} × ${settings.rows}`,
        <>
          <Text style={styles.rowSubtitle}>Apps in each row</Text>
          <Segmented options={GRID_COLUMNS} value={settings.columns} onChange={(columns) => update({ columns })} />
          <Text style={styles.rowSubtitle}>Rows on one screen</Text>
          <Segmented options={GRID_ROWS} value={settings.rows} onChange={(rows) => update({ rows })} />
        </>,
      )}
      {item(
        'icons',
        'App icons',
        settings.themedIcons ? 'Themed colour' : 'Original',
        <Segmented
          options={['Original', 'Themed colour'] as const}
          value={settings.themedIcons ? 'Themed colour' : 'Original'}
          onChange={(v) => update({ themedIcons: v === 'Themed colour' })}
        />,
      )}
      <Row
        title="Search bar"
        subtitle="Above the bottom icons: apps and the web"
        right={
          <Switch
            accessibilityLabel="Search bar"
            value={settings.searchBar}
            onValueChange={(searchBar) => update({ searchBar })}
            trackColor={{ true: md.primary, false: ink.a(0.25) }}
            thumbColor="#FFFFFF"
          />
        }
      />
      <Divider />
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
              style={[local.shapeBox, settings.iconShape === shape && { borderColor: md.primary }]}
            >
              <View style={[local.shape, { backgroundColor: md.primary, borderRadius: CORNER[shape] * 40 }]} />
            </Pressable>
          ))}
        </View>,
      )}
      {item(
        'size',
        'Icon size',
        SIZE_NAMES[settings.iconSize],
        <Segmented options={ICON_SIZES} value={settings.iconSize} onChange={(iconSize) => update({ iconSize })} label={(v) => SIZE_NAMES[v]} />,
      )}
    </View>
  );
}

const local = StyleSheet.create({
  choices: { gap: space.sm, paddingBottom: space.lg },
  shapes: { flexDirection: 'row', justifyContent: 'space-between' },
  shapeBox: { padding: space.sm, borderWidth: 2, borderColor: 'transparent', borderRadius: 16 },
  shape: { width: 40, height: 40 },
});
