import { View } from 'react-native';

import { Card, Heading, Row } from '../components/help/ui';
import { CATEGORY_NAMES, statistics, type HistoryItem } from './logic';
import { Button, Note } from './parts';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function Statistics({ items, now, onClose }: { items: HistoryItem[]; now: number; onClose: () => void }) {
  const s = statistics(items, now);
  const rows = (list: [string, number][]) => (
    <Card>
      {list.map(([name, n]) => (
        <Row key={name} title={name} value={String(n)} />
      ))}
    </Card>
  );
  return (
    <>
      <Card>
        <Row title="Today" value={String(s.today)} />
        <Row title="Last 7 days" value={String(s.week)} />
        <Row title="Last 30 days" value={String(s.month)} />
        <Row title="Important, last 30 days" value={String(s.important)} />
      </Card>
      <Heading>Day by day</Heading>
      {rows(s.byDay.map((d) => [DAYS[new Date(d.at).getDay()], d.count]))}
      {s.month > 0 && (
        <View>
          <Heading>Busiest apps</Heading>
          {rows(s.byApp)}
          <Heading>By kind</Heading>
          {rows(s.byCategory.map(([c, n]) => [CATEGORY_NAMES[c], n]))}
        </View>
      )}
      <Note>Counted from the newest 500 saved notifications, so deleted and expired ones are not included.</Note>
      <Button title="Back to history" quiet onPress={onClose} />
    </>
  );
}
