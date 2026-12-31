import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { feel } from '../../design/feel';
import { askForMessages, letMessagesIn, openAppList } from '../../messages/ask';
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
    void look();
    const sub = AppState.addEventListener('change', (s) => void (s === 'active' && look()));
    return () => sub.remove();
  }, []);
  if (!hasMessages) return null;
  const turn = async (on: boolean) => {
    if (!on) return openAppList('Choose another app under “SMS app”');
    setAsked(!(await askForMessages()));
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
            <Row title="Switch did not work?" subtitle="Tap, then “SMS app”, then “Phone Themes”" icon="help" tint={TINTS.orange} onPress={() => openAppList('Tap “SMS app”, then “Phone Themes”')} chevron />
            <Row title="Chosen there already?" subtitle="Then only this is missing: allow messages" icon="checkmark" tint={TINTS.green} onPress={() => void letMessagesIn()} chevron />
            <Row title="Not in that list?" subtitle="Tap, then the three dots at the top, “Allow restricted settings”. No three dots: it is allowed already" icon="list" tint={TINTS.grey} onPress={() => Native.openAppPage()} chevron />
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
