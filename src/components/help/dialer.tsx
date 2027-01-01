import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { LockGate } from '../../dialer/components/LockGate';
import { ContactCtx, type ContactUI } from '../../dialer/contacts/context';
import { DataProvider } from '../../dialer/data';
import { hasDialer, Native, quiet } from '../../dialer/native';
import { loadPrefs } from '../../dialer/prefs';
import { PageView, type SettingsPage as DialerPage } from '../../dialer/screens/Settings';
import { DARK, ForcedTheme, LIGHT } from '../../dialer/theme';
import { launchIntent } from '../../launch';
import { isLightScheme } from '../../pixel/scheme';
import { noted } from '../../support/errorLog';
import { CallSettings } from './calls';
import { Go } from './Go';
import { Card, CARD, DIM, FILL, INK, LINE, PAGE, styles, TINTS } from './ui';

/** Settings → Dialer: all there is for calls, the phone app's own choices too. */
export function DialerSettings() {
  const [counts, setCounts] = useState({ recordings: 0, blocked: 0 });
  useEffect(() => {
    if (!hasDialer) return;
    void Promise.allSettled([Native.recordings(), Native.blocked()]).then(([r, b]) =>
      setCounts({ recordings: r.status === 'fulfilled' ? r.value.length : 0, blocked: b.status === 'fulfilled' ? b.value.length : 0 }),
    );
  }, []);
  const many = (n: number) => (n > 0 ? String(n) : undefined);
  return (
    <>
      <CallSettings />
      {hasDialer && (
        <>
          <Card icons>
            <Go page="dialCalls" title="Calls" subtitle="SIM, spam, call screen, ringing" icon="call" tint={TINTS.green} />
            <Go page="dialVoice" title="Voice clarity" icon="mic" tint={TINTS.teal} />
            <Go page="dialRecordings" title="Recordings" value={many(counts.recordings)} icon="recording" tint={TINTS.red} />
            <Go page="dialBlocked" title="Blocked numbers" value={many(counts.blocked)} icon="ban" tint={TINTS.violet} />
            <Go page="dialClean" title="Clean up contacts" icon="people" tint={TINTS.teal} />
          </Card>
          <Card icons>
            <Go page="dialLook" title="Display and sounds" icon="sunny" tint={TINTS.orange} />
            <Go page="dialAbout" title="Backup and help" icon="information-circle" tint={TINTS.grey} />
          </Card>
        </>
      )}
    </>
  );
}

const nothing = () => {};
/** The phone app is not open here: a contact is shown by Android's own page for it. */
const contacts: ContactUI = {
  openContact: (id) => void launchIntent('android.intent.action.VIEW', { data: `content://com.android.contacts/contacts/${id}` }).catch(noted('contact')),
  openNumber: nothing,
  newContact: nothing,
  editContact: nothing,
  offerAdd: nothing,
  pickContact: nothing,
};

/** One page of the phone app's own settings, in the colours of these. With "Lock Dialer" on, it asks as the phone app does. */
export function DialerPart({ page }: { page: DialerPage }) {
  useEffect(() => void loadPrefs().catch(quiet), []);
  const light = isLightScheme();
  const look = useMemo(
    () => ({ ...(light ? LIGHT : DARK), bg: PAGE, text: INK, sub: DIM, line: LINE, fill: FILL, card: CARD, solid: CARD, glassTop: CARD, glassBottom: CARD }),
    [light],
  );
  const inside = <PageView page={page} />;
  return (
    <ForcedTheme.Provider value={look}>
      <ContactCtx.Provider value={contacts}>
        <View style={styles.fill}>
          <LockGate>{page === 'cleaner' || page === 'recordings' || page === 'about' ? <DataProvider>{inside}</DataProvider> : inside}</LockGate>
        </View>
      </ContactCtx.Provider>
    </ForcedTheme.Provider>
  );
}
