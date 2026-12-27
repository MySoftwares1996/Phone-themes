import { useState } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from '../design/systemFont';
import { onCard } from './SwipeAway';
import { RoundTile, type TileLook } from './TileViews';

/** Round shortcuts to a page: three rows of four. */
export const PER_PAGE = 12;

type Props = { tiles: TileLook[]; look: ViewStyle; onPress: (id: string) => void; onHold: (id: string) => void };

/**
 * The shortcuts under the fixed half of Control Center, in pages moved sideways. A sideways swipe that starts
 * here turns the page; anywhere else it changes centre, as before.
 */
export function SmallPages({ tiles, look, onPress, onHold }: Props) {
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const pages = Array.from({ length: Math.ceil(tiles.length / PER_PAGE) }, (_, i) => tiles.slice(i * PER_PAGE, (i + 1) * PER_PAGE));
  const at = Math.min(page, pages.length - 1);
  const claim = (held: boolean) => () => {
    onCard.now = held;
  };
  return (
    <View style={styles.box}>
      <ScrollView
        horizontal
        pagingEnabled
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onScroll={(e) => width && setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        scrollEventThrottle={32}
        onTouchStart={claim(true)}
        onTouchEnd={claim(false)}
        onTouchCancel={claim(false)}
      >
        {pages.map((list, i) => (
          <View key={i} style={[styles.page, width ? { width } : null]}>
            {list.map((tile) => (
              <View key={tile.id} style={styles.cell}>
                <RoundTile tile={tile} look={look} onPress={() => onPress(tile.id)} onLongPress={() => onHold(tile.id)} />
                {/* The button already says its name to a screen reader. */}
                <Text numberOfLines={1} importantForAccessibility="no" style={styles.name}>{tile.name}</Text>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
      {pages.length > 1 && (
        <View accessible accessibilityLabel={`Page ${at + 1} of ${pages.length}`} style={styles.dots}>
          {pages.map((_, i) => (
            <View key={i} style={[styles.dot, i === at && styles.dotOn]} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  page: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start', rowGap: 14 },
  cell: { width: '25%', alignItems: 'center', gap: 4 },
  name: { maxWidth: '100%', paddingHorizontal: 2, color: '#FFFFFF', fontSize: 11 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)' },
  dotOn: { backgroundColor: '#FFFFFF' },
});
