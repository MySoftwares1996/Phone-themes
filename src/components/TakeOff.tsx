import { useEffect, useSyncExternalStore } from 'react';
import { Animated, StyleSheet } from 'react-native';

import { stage, stepped } from '../takeOff';

/** Over the home screen as an app opens from it: the shade, and the icon that was tapped, coming up out of its place. */
export function TakeOff() {
  useEffect(() => stage.show(), []);
  const lifted = useSyncExternalStore(stage.subscribe, stage.now);
  return (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shade, stepped.shade]} />
      {lifted && (
        <Animated.View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          style={[styles.lifted, { left: lifted.place[0], top: lifted.place[1], width: lifted.place[2], height: lifted.place[3] }, stepped.lifted]}
        >
          {lifted.node}
        </Animated.View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  shade: { backgroundColor: '#000000' },
  lifted: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
});
