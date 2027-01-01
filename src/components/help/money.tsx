import { useState } from 'react';

import { Native, openMessages } from '../../messages/native';
import { LIMITS, MONTH_STARTS, useMoney, useMoneySettings } from '../../money/money';
import { rupees, type Payment } from '../../money/read';
import { setKept } from '../../settings/kept';
import { formatWhen } from '../../widgets/people';
import { Choice } from './choice';
import { KeptSwitch } from './service';
import { Card, Footer, Heading, Row, TINTS } from './ui';

const nth = (n: number) => `${n}${n === 1 ? 'st' : 'th'} of the month`;

/** Settings → Widgets → Money card: how it counts, and every payment it counted. */
export function MoneySettings() {
  const { first, limit, hide } = useMoneySettings();
  const money = useMoney(true, first);
  const [most, setMost] = useState(20);
  const row = (p: Payment) => (
    <Row
      key={p.id}
      title={p.who || (p.out ? 'Paid' : 'Came in')}
      subtitle={formatWhen(p.at)}
      value={`${p.out ? '' : '+'}${rupees(p.rupees)}`}
      icon={p.out ? 'arrow-up' : 'arrow-down'}
      tint={p.out ? TINTS.orange : TINTS.green}
      onPress={() => void openMessages(p.thread)}
      chevron
    />
  );
  return (
    <>
      {money.state === 'ask' && (
        <>
          <Card icons>
            <Row title="One more step" subtitle="Turn on Theme messages, so that the bank’s messages can be read" icon="chatbubble" tint={TINTS.green} onPress={() => Native.openSettings()} chevron />
          </Card>
          <Footer>The card counts from your bank’s SMS, on this phone only. Nothing is sent anywhere.</Footer>
        </>
      )}
      <Card icons>
        <Choice title="Month starts on" icon="calendar" tint={TINTS.red} options={MONTH_STARTS} value={MONTH_STARTS.find((d) => d === first) ?? 1} name={nth} onChange={(d) => setKept('moneyFirst', String(d))} />
        <Choice title="Monthly limit" note="The ring turns orange near it and red beyond it." icon="speedometer" tint={TINTS.orange} options={LIMITS} value={LIMITS.find((n) => n === limit) ?? 0} name={(n) => (n ? rupees(n) : 'None')} onChange={(n) => setKept('moneyLimit', String(n))} />
        <KeptSwitch name="moneyHide" off title="Hide the numbers" subtitle="A tap on the card shows them for a moment" icon="eye-off" tint={TINTS.dark} />
      </Card>
      {money.state === 'there' && (
        <>
          <Heading>This month</Heading>
          <Card>
            <Row title="Spent" value={rupees(money.spent)} />
            <Row title="Came in" value={rupees(money.came)} />
            {limit > 0 && <Row title={money.spent > limit ? 'Over the limit' : 'Left'} value={rupees(Math.abs(limit - money.spent))} />}
          </Card>
          {hide ? null : money.list.length ? (
            <Card icons>
              {money.list.slice(0, most).map(row)}
              {money.list.length > most && <Row title="Show more" icon="ellipsis-horizontal" tint={TINTS.grey} onPress={() => setMost(most + 30)} />}
            </Card>
          ) : (
            <Footer>No bank message with a payment yet this month.</Footer>
          )}
          <Footer>Counted from your bank’s SMS, on this phone only. Cash, and payments without an SMS, are not in it.</Footer>
        </>
      )}
    </>
  );
}
