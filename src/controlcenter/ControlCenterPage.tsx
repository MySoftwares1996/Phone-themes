import { useState } from 'react';
import { ImageBackground, StyleSheet } from 'react-native';

import { Chips } from '../components/help/homeScreen';
import { Heading } from '../components/help/ui';
import { Controls } from './Controls';
import { History } from './History';
import { controlCenter } from './native';
import { Reminders } from './Reminders';
import { TopSwipeCard } from './TopSwipeCard';

const TABS = ['controls', 'history', 'reminders'] as const;
const TAB_NAMES = { controls: 'Buttons', history: 'Notifications', reminders: 'Reminders' };
const BACKGROUND = require('../../assets/control-background-27.jpg') as number;

/** Settings → Control Center. */
export function ControlCenterPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('controls');
  if (!controlCenter) return null;
  return (
    <>
      <Chips options={TABS} value={tab} onChange={setTab} label={(t) => TAB_NAMES[t]} />
      {tab === 'controls' && <TopSwipeCard />}
      {tab === 'controls' && <Heading>Buttons</Heading>}
      {tab === 'controls' ? (
        // The glass needs its dark picture behind it: on the white page its white words could not be read.
        <ImageBackground source={BACKGROUND} resizeMode="cover" style={styles.glass} imageStyle={styles.picture}>
          <Controls cc={controlCenter} />
        </ImageBackground>
      ) : tab === 'history' ? (
        <History cc={controlCenter} />
      ) : (
        <Reminders cc={controlCenter} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  glass: { paddingVertical: 16, borderRadius: 28, overflow: 'hidden', backgroundColor: '#13293C' },
  picture: { borderRadius: 28 },
});
