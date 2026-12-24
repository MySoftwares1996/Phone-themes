import { View } from 'react-native';
import { Text } from '../../design/systemFont';
import { launchIntent } from '../../launch';
import { useMinute } from '../../hooks/useMinute';
import { eventWhen } from '../../lockscreen/eventWhen';
import { useNextEvent } from '../useWidgetData';
import { noted } from '../../support/errorLog';
import { RED_SOFT, type WidgetProps, scaleOf, Shell, Action, smallText, styles } from './shared';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** This month as a small grid, today in a red circle. */
function MiniMonth({ now, width, height, s }: { now: Date; width: number; height: number; s: number }) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [...Array.from({ length: first }, () => null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const rows = Math.ceil(cells.length / 7);
  const cellW = width / 7;
  const head = 14 * s;
  const cellH = Math.min(16 * s, (height - head * 2) / rows);
  const font = Math.min(9.5 * s, cellH * 0.62);
  const today = now.getDate();
  return (
    <View style={{ width }}>
      <Text numberOfLines={1} style={[styles.weekday, { color: RED_SOFT, fontSize: 10 * s, height: head }]}>
        {now.toLocaleDateString([], { month: 'long' })}
      </Text>
      <View style={styles.monthGrid}>
        {DAY_LETTERS.map((l, i) => (
          <Text key={`h${i}`} style={[styles.monthHead, { width: cellW, height: head, fontSize: font }]}>
            {l}
          </Text>
        ))}
        {cells.map((n, i) => (
          <View key={i} style={[styles.centerBoth, { width: cellW, height: cellH }]}>
            {n != null &&
              (n === today ? (
                <View style={[styles.todayDot, { width: cellH * 0.95, height: cellH * 0.95, borderRadius: cellH }]}>
                  <Text style={[styles.todayText, { fontSize: font }]}>{n}</Text>
                </View>
              ) : (
                <Text style={[styles.monthDay, { fontSize: font }]}>{n}</Text>
              ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const timeOf = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export function CalendarWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const { state, request } = useNextEvent(active);
  const now = useMinute(active);
  const s = scaleOf(height);
  const openCalendar = () =>
    launchIntent('android.intent.action.VIEW', {
      data: `content://com.android.calendar/time/${now.getTime()}`,
    }).catch(noted('widgets'));
  const event = state.kind === 'ready' ? state.event : null;
  const eventDay = event && eventWhen(event, now);
  // One that started on an earlier day and is still on belongs to today too.
  const today = !!eventDay && !eventDay.day;
  const when = event ? (event.allDay ? 'All day' : event.end > event.begin && today ? `${timeOf(event.begin)} – ${timeOf(event.end)}` : timeOf(event.begin)) : '';

  const eventView =
    state.kind === 'needs-permission' ? (
      <Action text="Show events" color={RED_SOFT} s={s} />
    ) : event && today ? (
      <View style={styles.eventRow}>
        <View style={styles.eventBar} />
        <View style={styles.flex}>
          <Text numberOfLines={widget.size === 'medium' ? 2 : 1} style={[styles.eventTitle, { fontSize: smallText(s) }]}>
            {event.title || 'Event'}
          </Text>
          <Text numberOfLines={1} style={[styles.inkMuted, { fontSize: smallText(s) }]}>
            {when}
          </Text>
        </View>
      </View>
    ) : state.kind === 'ready' ? (
      <View>
        <Text numberOfLines={1} style={[styles.inkMuted, { fontSize: smallText(s) }]}>
          No more events
        </Text>
        {event && (
          <Text numberOfLines={1} style={[styles.inkMuted, { fontSize: smallText(s) }]}>
            {eventDay?.weekday} · {event.title || 'Event'}
          </Text>
        )}
      </View>
    ) : null;

  const onPress = state.kind === 'needs-permission' ? request : openCalendar;
  const shell = {
    onLongPress: onHold,
    width,
    height,
    onPress,
    label: 'Calendar',
    editing,
  };
  const page = (big: number) => (
    <>
      <Text numberOfLines={1} style={[styles.weekday, { color: RED_SOFT, fontSize: smallText(s) }]}>
        {now.toLocaleDateString([], { weekday: 'long' })}
      </Text>
      <Text style={[styles.pageNumber, { fontSize: big * s, letterSpacing: -1, lineHeight: big * 1.09 * s }]}>{now.getDate()}</Text>
    </>
  );
  if (widget.size === 'medium') {
    const pad = Math.max(12, Math.min(15, width * 0.09));
    const half = (width - pad * 2) / 2;
    return (
      <Shell {...shell} style={styles.row}>
        <View style={[styles.flex, styles.between]}>
          <View>{page(38)}</View>
          {eventView}
        </View>
        <MiniMonth now={now} width={half - 8} height={height - pad * 2} s={s} />
      </Shell>
    );
  }
  return (
    <Shell {...shell} style={styles.between}>
      <View>{page(44)}</View>
      {eventView}
    </Shell>
  );
}

// ---------- Music ----------
