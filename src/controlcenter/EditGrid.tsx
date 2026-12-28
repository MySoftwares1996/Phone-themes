import { useMemo, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';

import { Minus } from '../components/editParts';
import { Text } from '../design/systemFont';
import { useLatest } from '../hooks/useLatest';
import { Picture, type TileLook } from './TileViews';

const COLUMNS = 4;

/** Where a shortcut dragged this far from its place lands. */
export function dropIndex(from: number, dx: number, dy: number, cell: { width: number; height: number }, count: number) {
  if (!cell.width || !cell.height) return from;
  const column = Math.min(COLUMNS - 1, Math.max(0, (from % COLUMNS) + Math.round(dx / cell.width)));
  const row = Math.max(0, Math.floor(from / COLUMNS) + Math.round(dy / cell.height));
  return Math.min(count - 1, row * COLUMNS + column);
}

export function moveTo(list: string[], from: number, to: number) {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

function Item({ tile, onRemove, onDrop, onMove }: { tile: TileLook; onRemove: () => void; onDrop: (dx: number, dy: number) => void; onMove: (by: number) => void }) {
  const [at] = useState(() => new Animated.ValueXY());
  const [lifted, setLifted] = useState(false);
  // The page redraws each second.
  const drop = useLatest(onDrop);
  const pan = useMemo(() => {
    const settle = () => {
      at.setValue({ x: 0, y: 0 });
      setLifted(false);
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 8,
      onPanResponderGrant: () => setLifted(true),
      onPanResponderMove: (_e, g) => at.setValue({ x: g.dx, y: g.dy }),
      onPanResponderRelease: (_e, g) => {
        settle();
        drop(g.dx, g.dy);
      },
      onPanResponderTerminate: settle,
      onPanResponderTerminationRequest: () => false,
    });
  }, [at, drop]);
  return (
    <Animated.View {...pan.panHandlers} style={[styles.cell, lifted && styles.lifted, { transform: at.getTranslateTransform() }]}>
      <View>
        <View
          style={styles.round}
          accessible
          accessibilityLabel={tile.name}
          accessibilityActions={[{ name: 'increment', label: 'Move later' }, { name: 'decrement', label: 'Move earlier' }]}
          onAccessibilityAction={(e) => onMove(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        >
          <Picture tile={tile} size={24} color="#FFFFFF" />
        </View>
        <Minus label={tile.name} onPress={onRemove} />
      </View>
      <Text style={styles.name} numberOfLines={1}>
        {tile.name}
      </Text>
    </Animated.View>
  );
}

/** The shortcuts as they are on the page: drag one to another place, or take it off with "−". */
export function EditGrid({ tiles, onChange }: { tiles: TileLook[]; onChange: (ids: string[]) => void }) {
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const ids = tiles.map((t) => t.id);
  const rows = Math.ceil(tiles.length / COLUMNS);
  const go = (from: number, to: number) => {
    if (to !== from && to >= 0 && to < ids.length) onChange(moveTo(ids, from, to));
  };
  return (
    <View
      style={styles.grid}
      onLayout={(e) => {
        setWidth(e.nativeEvent.layout.width);
        setHeight(e.nativeEvent.layout.height);
      }}
    >
      {tiles.map((tile, i) => (
        <Item
          key={tile.id}
          tile={tile}
          onRemove={() => onChange(ids.filter((id) => id !== tile.id))}
          onDrop={(dx, dy) => go(i, dropIndex(i, dx, dy, { width: width / COLUMNS, height: height / Math.max(1, rows) }, ids.length))}
          onMove={(by) => go(i, i + by)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '25%', alignItems: 'center', paddingVertical: 8, gap: 4 },
  lifted: { zIndex: 2, opacity: 0.85 },
  round: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(96,165,200,0.28)', borderWidth: 1, borderColor: 'rgba(160,222,245,0.45)' },
  name: { color: '#fff', fontSize: 10.5, maxWidth: 76, textAlign: 'center' },
});
