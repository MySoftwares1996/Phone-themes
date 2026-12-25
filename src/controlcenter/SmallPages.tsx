import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '../design/systemFont';
import { Soft } from './Soft';
import { onCard } from './SwipeAway';
import { GLASS, LIT, Picture, SHINE, type TileLook } from './TileViews';
import { CONTROLS } from './tiles';

/** Small round shortcuts to a page: three rows of four. */
export const PER_PAGE = 12;

/** The whole name where it fits under a small icon; a short one for the long ones ("DND" for Do not disturb). */
const FITS = 11;
function labelOf(tile: TileLook) {
  return tile.name.length <= FITS || tile.id === 'ringer' ? tile.name : (CONTROLS.find((c) => c.id === tile.id)?.short ?? tile.name);
}

type Props = { tiles: TileLook[]; onPress: (id: string) => void; onHold: (id: string) => void };

/**
 * The shortcuts under the fixed half of Control Center, in pages moved sideways. A sideways swipe that starts
 * here turns the page; anywhere else it changes centre, as before.
 */
export function SmallPages({ tiles, onPress, onHold }: Props) {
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
                <Soft
                  accessibilityRole="button"
                  accessibilityLabel={tile.name}
                  accessibilityState={{ selected: tile.on }}
                  accessibilityHint={tile.state || undefined}
                  onPress={() => onPress(tile.id)}
                  onLongPress={() => onHold(tile.id)}
                  style={[styles.round, tile.on && styles.lit, tile.dim && styles.dim]}
                >
                  <Picture tile={tile} size={22} color={tile.on ? tile.color : '#FFFFFF'} />
                </Soft>
                <Text numberOfLines={1} style={styles.name}>
                  {labelOf(tile)}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
      {pages.length > 1 && (
        <View accessibilityLabel={`Page ${at + 1} of ${pages.length}`} style={styles.dots}>
          {pages.map((_, i) => (
            <View key={i} style={[styles.dot, i === at && styles.dotOn]} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  page: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start', rowGap: 10 },
  cell: { width: '25%', alignItems: 'center', gap: 4 },
  round: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: GLASS, ...SHINE },
  lit: { backgroundColor: LIT, borderColor: LIT },
  dim: { opacity: 0.45 },
  name: { color: '#D6F0FA', fontSize: 11, maxWidth: '96%' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)' },
  dotOn: { backgroundColor: '#FFFFFF' },
});
