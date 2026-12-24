import { useState } from 'react';

import { Card, Heading, Row } from '../components/help/ui';
import { gigabytes } from './logic';
import type { controlCenter } from './native';

/** The phone's own facts, read when the page opens. */
export function Device({ cc }: { cc: NonNullable<typeof controlCenter> }) {
  const [d] = useState(() => cc.getDevice?.());
  if (!d) return null;
  return (
    <>
      <Heading>This phone</Heading>
      <Card>
        <Row title="Model" value={d.model} />
        <Row title="Android" value={`${d.android}, security update ${d.patch}`} />
        <Row title="Processor" value={d.processor} />
        <Row title="Memory" value={`${gigabytes(d.ramFree)} free of ${gigabytes(d.ramTotal)}`} />
        <Row title="Screen" value={d.screen} />
        {d.voltage !== null && <Row title="Battery voltage" value={`${d.voltage.toFixed(2)} V`} />}
      </Card>
    </>
  );
}
