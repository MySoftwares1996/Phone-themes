import { use, useMemo, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { Arrives, AsPictures } from './Arrives';
import { along, type Row } from './row';

/**
 * The round shortcuts, as many to a page as there is room for. Their pages come after Control Center in the same row, so the one swipe that
 * leads from centre to centre goes on to them; the controls above stay where they are. The dots say which page is on show.
 */
export function Shortcuts({ row, pages, wide, column, gap, down, apart, page, spot, ends = true }: {
  row: Row;
  pages: string[][];
  /** The width of a page. */
  wide: number;
  /** The width of one of its four columns, and the space between them: the same as in the rows above. */
  column: number;
  gap: number;
  /** The space from one row to the next. */
  down: number;
  /** From one page to the next: the width of the screen, so that a page goes out of sight at its edge. */
  apart: number;
  /** The one on show, from 1. */
  page: number;
  spot: (id: string) => ReactNode;
  /** Nothing comes after the last page. */
  ends?: boolean;
}) {
  const count = pages.length;
  const pictures = use(AsPictures);
  const translateX = useMemo(() => along(row.at, { from: 1, to: count, wide: apart, after: ends }), [row, count, apart, ends]);
  // Each dot lights up as its page comes, and goes out as it leaves.
  const lit = useMemo(
    () => pages.map((_, i) => row.at.interpolate({ inputRange: [i, i + 1, i + 2], outputRange: [i === 0 ? 1 : 0, 1, i === count - 1 ? 1 : 0], extrapolate: 'clamp' })),
    // Only how many there are: the pages themselves are made anew with every drawing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [row, count],
  );
  return (
    <>
      <View style={[styles.rest, { width: wide }]}>
        <Animated.View style={[styles.strip, { width: apart * count, transform: [{ translateX }] }]}>
          {pages.map((ids, i) => (
            <View
              key={i}
              style={[styles.grid, { width: wide, columnGap: gap, rowGap: down, marginRight: apart - wide }]}
              accessibilityElementsHidden={i + 1 !== page}
              importantForAccessibility={i + 1 === page ? 'auto' : 'no-hide-descendants'}
            >
              {/* Those out of sight need no picture of them. */}
              <AsPictures value={pictures && i + 1 === page}>
                {ids.map((id, at) => (
                  <Arrives key={id} order={3 + Math.floor(at / 4)} side={((at % 4) - 1.5) / 1.5} style={[styles.spot, { width: column }]}>{spot(id)}</Arrives>
                ))}
              </AsPictures>
            </View>
          ))}
        </Animated.View>
      </View>
      {count > 1 && (
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`Shortcuts, page ${page} of ${count}`}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => row.go(Math.max(1, page + (e.nativeEvent.actionName === 'increment' ? 1 : -1)))}
          style={styles.dots}
        >
          {lit.map((opacity, i) => (
            <View key={i} style={styles.dot}>
              <Animated.View style={[styles.dot, styles.lit, { opacity }]} />
            </View>
          ))}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  rest: { flexGrow: 1 },
  strip: { flexDirection: 'row', alignItems: 'flex-start' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  spot: { alignItems: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 4, paddingVertical: 4 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.35)' },
  lit: { backgroundColor: '#FFFFFF' },
});
