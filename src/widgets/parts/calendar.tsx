import { View } from 'react-native';
import { Text } from '../../design/systemFont';
import { launchIntent } from '../../launch';
import { useMinute } from '../../hooks/useMinute';
import { eventWhen } from '../../lockscreen/eventWhen';
import { useNextEvent } from '../useWidgetData';
import { noted } from '../../support/errorLog';
import { Beside, BOLD_LINE, easy, fitsIn, grown, LINE, LOW, NARROW, padOf, RED_SOFT, roomOf, type WidgetProps, scaleOf, Shell, Action, smallText, styles } from './shared';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** This month as a small grid, today in a red circle. A row for each week, so that a day never slips under another weekday. */
function MiniMonth({ now, width, height, s }: { now: Date; width: number; height: number; s: number }) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const weeks = Array.from({ length: Math.ceil((first + days) / 7) }, (_, w) => Array.from({ length: 7 }, (_, d) => w * 7 + d - first + 1));
  const head = 14 * s;
  // Where the days would get too small, the month's name gives way to them.
  const name = height >= 92 ? Math.max(head, 17 * grown()) : 0;
  const cellH = Math.min(16 * s, (height - name - head) / weeks.length);
  const font = Math.min(Math.max(9.5, 9.5 * s), cellH * 0.66);
  const today = now.getDate();
  return (
    <View style={{ width }}>
      {name > 0 && (
        <Text numberOfLines={1} style={[styles.weekday, { color: RED_SOFT, fontSize: easy(10 * s), height: name }]}>
          {now.toLocaleDateString([], { month: 'long' })}
        </Text>
      )}
      <View style={styles.monthRow}>
        {DAY_LETTERS.map((l, i) => (
          <Text key={i} style={[styles.monthHead, styles.flex, { height: head, fontSize: font }]}>
            {l}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={styles.monthRow}>
          {week.map((n) => (
            <View key={n} style={[styles.flex, styles.centerBoth, { height: cellH }]}>
              {n === today ? (
                <View style={[styles.todayDot, { width: cellH * 0.95, height: cellH * 0.95, borderRadius: cellH }]}>
                  <Text style={[styles.todayText, { fontSize: font }]}>{n}</Text>
                </View>
              ) : (
                n >= 1 && n <= days && <Text style={[styles.monthDay, { fontSize: font }]}>{n}</Text>
              )}
            </View>
          ))}
        </View>
      ))}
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
  const asks = state.kind === 'needs-permission';
  const event = state.kind === 'ready' ? state.event : null;
  const eventDay = event && eventWhen(event, now);
  // One that started on an earlier day and is still on belongs to today too.
  const today = !!eventDay && !eventDay.day;
  const next = event && !today ? `${eventDay?.weekday} · ${event.title || 'Event'}` : undefined;
  /** When it is, its end too where there is room for it. */
  const whenIn = (across: number) => {
    if (!event) return '';
    if (event.allDay) return 'All day';
    const span = `${timeOf(event.begin)} – ${timeOf(event.end)}`;
    return event.end > event.begin && today && fitsIn(span, across) ? span : timeOf(event.begin);
  };

  const medium = widget.size === 'medium';
  const pad = padOf(width);
  const shell = {
    onLongPress: onHold,
    width,
    height,
    onPress: asks ? request : openCalendar,
    label: 'Calendar',
    editing,
  };
  const weekday = now.toLocaleDateString([], { weekday: 'short' });

  const narrow = width < NARROW;
  if (height < LOW && (medium || narrow)) {
    // The day alone may reach nearer to the edge.
    const room = narrow ? height - 10 : roomOf(width, height);
    const day = Math.min(30, (room / grown() - BOLD_LINE) / 1.1);
    const across = width - pad * 2 - 44;
    const words = narrow
      ? {}
      : asks
        ? { title: 'Show events' }
        : event && today
          ? { title: event.title || 'Event', text: whenIn(across), lines: room / grown() >= 2 * BOLD_LINE + LINE - 1 ? 2 : 1 }
          : state.kind === 'ready'
            ? { title: fitsIn('No more events', across, true) ? 'No more events' : 'No events', text: next }
            : {};
    return (
      <Shell {...shell} style={[styles.low, narrow && styles.centerBoth]}>
        <Beside
          sign={
            <View style={styles.dayCell}>
              <Text numberOfLines={1} style={[styles.weekday, { color: RED_SOFT, fontSize: 13 }]}>
                {weekday}
              </Text>
              <Text style={[styles.pageNumber, { fontSize: day, letterSpacing: -1, lineHeight: day * 1.1 }]}>{now.getDate()}</Text>
            </View>
          }
          {...words}
          room={room}
        />
      </Shell>
    );
  }

  const half = (width - pad * 2) / 2;
  const column = medium ? half - 8 : width - pad * 2;
  const r = (height - pad * 2) / grown();
  // The number gives way to what stands under it; where little would be left of it, day and number share one line.
  const under = asks ? 30 : event && today ? BOLD_LINE + LINE : event ? 2 * LINE : LINE;
  const day = Math.min((medium ? 38 : 44) * s, (r - under - 4 - BOLD_LINE) / 1.09);
  const flat = day < 24;
  const titleLines = medium && r - (flat ? 24 : BOLD_LINE + day * 1.09) - LINE >= 2 * BOLD_LINE - 2 ? 2 : 1;

  const page = flat ? (
    <Text numberOfLines={1} style={[styles.weekday, { color: RED_SOFT, fontSize: 15 }]}>
      {weekday} <Text style={[styles.pageNumber, { fontSize: 20 }]}>{now.getDate()}</Text>
    </Text>
  ) : (
    <View>
      <Text numberOfLines={1} style={[styles.weekday, { color: RED_SOFT, fontSize: smallText(s) }]}>
        {now.toLocaleDateString([], { weekday: 'long' })}
      </Text>
      <Text style={[styles.pageNumber, { fontSize: day, letterSpacing: -1, lineHeight: day * 1.09 }]}>{now.getDate()}</Text>
    </View>
  );

  const eventView = asks ? (
    <Action text="Show events" color={RED_SOFT} s={s} />
  ) : event && today ? (
    <View style={styles.eventRow}>
      <View style={styles.eventBar} />
      <View style={styles.flex}>
        <Text numberOfLines={titleLines} style={[styles.eventTitle, { fontSize: smallText(s) }]}>
          {event.title || 'Event'}
        </Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.inkMuted, { fontSize: smallText(s) }]}>
          {whenIn((column - 10) * 1.2)}
        </Text>
      </View>
    </View>
  ) : state.kind === 'ready' ? (
    <View>
      <Text numberOfLines={1} style={[styles.inkMuted, { fontSize: smallText(s) }]}>
        {fitsIn('No more events', column) ? 'No more events' : 'No events'}
      </Text>
      {event && (
        <Text numberOfLines={1} style={[styles.inkMuted, { fontSize: smallText(s) }]}>
          {next}
        </Text>
      )}
    </View>
  ) : null;

  if (medium) {
    return (
      <Shell {...shell} style={styles.row}>
        <View style={[styles.flex, styles.between]}>
          {page}
          {eventView}
        </View>
        <MiniMonth now={now} width={half - 8} height={height - pad * 2} s={s} />
      </Shell>
    );
  }
  return (
    <Shell {...shell} style={styles.between}>
      {page}
      {eventView}
    </Shell>
  );
}

// ---------- Music ----------
