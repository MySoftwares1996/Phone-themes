import { useEffect, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';

import { feel } from '../design/feel';
import { reduceMotion } from '../design/motionPrefs';
import { atPace } from '../design/pace';
import { Text } from '../design/systemFont';
import { isLightScheme } from '../pixel/scheme';

/** Two to four short answers side by side, the one in use under a pill that glides to it. `dark` on a dark panel. */
export function Segments<T extends string>({ options, value, name, onChange, dark, label }: {
  options: readonly T[];
  value: T;
  name: (v: T) => string;
  onChange: (v: T) => void;
  dark?: boolean;
  /** Read out before each answer, where the answer alone says too little. */
  label?: string;
}) {
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.indexOf(value));
  const [at] = useState(() => new Animated.Value(index));
  useEffect(() => {
    if (reduceMotion()) at.setValue(index);
    else Animated.spring(at, { ...atPace({ stiffness: 300, damping: 30 }), mass: 1, toValue: index, useNativeDriver: true }).start();
  }, [at, index]);
  const one = Math.max(0, width - PAD * 2) / options.length;
  const light = !dark && isLightScheme();
  const ink = light ? '#101013' : '#FFFFFF';
  return (
    <View
      accessibilityRole="tablist"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', height: 42, borderRadius: 21, padding: PAD, backgroundColor: light ? '#E4E4EA' : 'rgba(255,255,255,0.11)' }}
    >
      {one > 0 && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: PAD,
            top: PAD,
            bottom: PAD,
            width: one,
            borderRadius: 18,
            backgroundColor: light ? '#FFFFFF' : 'rgba(255,255,255,0.24)',
            boxShadow: '0px 2px 8px rgba(0,0,0,0.12)',
            transform: [{ translateX: at.interpolate({ inputRange: [0, 1], outputRange: [0, one] }) }],
          }}
        />
      )}
      {options.map((o) => (
        <Pressable
          key={o}
          accessibilityRole="tab"
          accessibilityLabel={label ? `${label}: ${name(o)}` : name(o)}
          accessibilityState={{ selected: o === value }}
          onPress={() => {
            if (o === value) return;
            feel('tick');
            onChange(o);
          }}
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}
        >
          <Text numberOfLines={1} style={{ color: ink, fontSize: 15, fontWeight: o === value ? '700' : '500', opacity: o === value ? 1 : 0.72 }}>
            {name(o)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const PAD = 3;
