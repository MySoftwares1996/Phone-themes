import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import type { InstalledApp } from '../../modules/launcher-kit';
import { ICON_SIZES, ICON_SPACING, useLauncherSettings } from '../settings/LauncherSettings';
import { useTheme } from '../theme/ThemeContext';
import { InstalledAppIcon } from './InstalledAppIcon';

function chunk<T>(items: T[], size: number): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += size) pages.push(items.slice(i, i + size));
  return pages.length ? pages : [[]];
}

/** Standard layout: every app laid out on swipeable home pages, columns × rows per page. */
export function HomePages({ apps }: { apps: InstalledApp[] }) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [page, setPage] = useState(0);

  const pages = useMemo(
    () => chunk(apps, settings.columns * settings.rows),
    [apps, settings.columns, settings.rows],
  );

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ width, height });
  };

  const { pad } = ICON_SPACING[settings.iconSpacing];
  const tile = ICON_SIZES[settings.iconSize];
  const rowHeight = (size.height - pad * 2) / settings.rows;
  const cellWidth = (size.width - pad * 2) / settings.columns;
  // Drop labels when the rows are too short to fit icon + label.
  const showLabels = rowHeight >= tile + 28;

  return (
    <View style={styles.fill}>
      <View style={styles.fill} onLayout={onLayout}>
        {size.width > 0 && (
          <FlatList
            key={`${settings.columns}x${settings.rows}`}
            data={pages}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(_, i) => String(i)}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / size.width))}
            renderItem={({ item }) => (
              <View style={[styles.page, { width: size.width, height: size.height, padding: pad }]}>
                {item.map((app) => (
                  <View key={app.packageName} style={{ width: cellWidth, height: rowHeight, justifyContent: 'center' }}>
                    <InstalledAppIcon app={app} width="100%" showLabel={showLabels} />
                  </View>
                ))}
              </View>
            )}
          />
        )}
      </View>
      {pages.length > 1 && (
        <View style={styles.dots}>
          {pages.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                { backgroundColor: i === page ? theme.colors.text : theme.colors.iconBackground },
              ]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start' },
  dots: { flexDirection: 'row', justifyContent: 'center', marginVertical: 8, gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
