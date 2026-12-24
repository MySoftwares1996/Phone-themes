import { useState } from 'react';

import { Chips } from '../components/help/homeScreen';
import { Controls } from './Controls';
import { History } from './History';
import { controlCenter } from './native';
import { Reminders } from './Reminders';
import { TopSwipeCard } from './TopSwipeCard';

const TABS = ['controls', 'history', 'reminders'] as const;
const TAB_NAMES = { controls: 'Controls', history: 'Notifications', reminders: 'Reminders' };

/** Settings → Control Center. */
export function ControlCenterPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('controls');
  if (!controlCenter) return null;
  return (
    <>
      <Chips options={TABS} value={tab} onChange={setTab} label={(t) => TAB_NAMES[t]} />
      {tab === 'controls' && <TopSwipeCard />}
      {tab === 'controls' ? <Controls cc={controlCenter} /> : tab === 'history' ? <History cc={controlCenter} /> : <Reminders cc={controlCenter} />}
    </>
  );
}
