import { useEffect, useState } from 'react';
import { AppState, ToastAndroid } from 'react-native';

import { feel } from '../../design/feel';
import { hasMessages, Native } from '../../messages/native';
import { keep, look, useMessages } from '../../messages/store';
import { startApp } from '../../startApp';
import { MESSAGES_ID } from '../../recents';
import { Card, Footer, Row, SwitchRow, TINTS } from './ui';

/** Settings → Messages. */
export function MessageSettings() {
  const { ours, sim, apart, dropCodes, delivered } = useMessages();
  const [asked, setAsked] = useState(false);
  const [sims] = useState(() => Native.sims());
  // Android's own question and list are other windows: looked at again on the way back.
  useEffect(() => {
    look();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => sub.remove();
  }, []);
  if (!hasMessages) return null;
  const turn = async (on: boolean) => {
    if (!on) {
      ToastAndroid.show('Choose another app under “SMS app”', ToastAndroid.LONG);
      return void Native.openDefaults();
    }
    const yes = await Native.askDefault().catch(() => false);
    setAsked(!yes);
    look();
  };
  const at = sims.list.findIndex((s) => s.sub === sim);
  const nextSim = () => {
    const ways = [-1, ...sims.list.map((s) => s.sub)];
    feel('tick');
    keep({ sim: ways[(ways.indexOf(at < 0 ? -1 : sim) + 1) % ways.length] });
  };
  return (
    <>
      <Card icons>
        <SwitchRow title="Theme messages" subtitle={ours ? 'Your message app for SMS' : 'One tap, then Android asks once'} icon="chatbubble" tint={TINTS.green} value={ours} onValueChange={(on) => void turn(on)} />
        {ours && <Row title="Open Messages" icon="open-outline" tint={TINTS.blue} onPress={() => startApp(MESSAGES_ID)} chevron />}
      </Card>
      <Footer>Your old messages come along by themselves, and stay if you go back to another app.</Footer>
      {!ours && (asked || Native.mayBeRestricted()) && (
        <>
          <Card icons>
            <Row title="Switch did not work?" subtitle="Tap, then the three dots at the top, “Allow restricted settings”. Come back and switch on again" icon="help" tint={TINTS.orange} onPress={() => Native.openAppPage()} chevron />
            <Row title="Android’s list" subtitle="Under “SMS app”, choose Phone Themes" icon="list" tint={TINTS.grey} onPress={() => Native.openDefaults()} chevron />
          </Card>
        </>
      )}
      {ours && (
        <Card icons>
          {sims.list.length > 1 && <Row title="Send with" value={at < 0 ? 'As the phone' : `SIM ${sims.list[at].slot}`} icon="hardware-chip" tint={TINTS.purple} onPress={nextSim} />}
          <SwitchRow title="Unknown senders apart" subtitle="Numbers that are not in your contacts" icon="person" tint={TINTS.orange} value={apart} onValueChange={(on) => keep({ apart: on })} />
          <SwitchRow title="Delete codes after a day" subtitle="Only messages with a one-time code" icon="trash" tint={TINTS.red} value={dropCodes} onValueChange={(on) => { keep({ dropCodes: on }); if (on) Native.tidy().catch(() => {}); }} />
          <SwitchRow title="Delivered sign" subtitle="Under your last message" icon="checkmark-done" tint={TINTS.blue} value={delivered} onValueChange={(on) => keep({ delivered: on })} />
        </Card>
      )}
      <Footer>SMS and picture messages. Hearts and effects show on this phone only.</Footer>
    </>
  );
}
