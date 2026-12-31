import { useEffect, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { feel } from '../../design/feel';
import { Text } from '../../design/systemFont';
import { space } from '../../design/tokens';
import { useInstalledApps } from '../../hooks/useInstalledApps';
import { themed } from '../../pixel/md';
import { useKept } from '../../settings/kept';
import { averageOf, LIMITS, readLimits, setLimit, timeWords, totalOf, type DayTime } from '../../screenTime';
import { noted } from '../../support/errorLog';
import { AppList, SmallIcon } from './AppList';
import { askChoice } from './choice';
import { Go } from './Go';
import { OneMoreStep, SERVICE, useService } from './service';
import { ACCENT, Card, DIM, Footer, Heading, INK, LINE, Row, TINTS } from './ui';

const FEW = 6;
const TALL = 120;
const dayName = (at: number, how: 'short' | 'long') => new Date(at).toLocaleDateString(undefined, { weekday: how });
const limitName = (minutes: number) => (minutes ? `${timeWords(minutes * 60_000)} a day` : 'No limit');

function askLimit(packageName: string, name: string, today?: number) {
  const now = readLimits()[packageName] ?? 0;
  askChoice({
    title: name,
    note: today === undefined ? 'How long a day?' : `Today: ${timeWords(today)}. How long a day?`,
    options: LIMITS.map((m) => ({ name: m ? timeWords(m * 60_000) : 'No limit' })),
    at: LIMITS.indexOf(now as (typeof LIMITS)[number]),
    onPick: (i) => setLimit(packageName, LIMITS[i]),
  });
}

/** Seven days, today last. A tap on a day shows its apps below. */
function Week({ days, at, onPick }: { days: DayTime[]; at: number; onPick: (at: number) => void }) {
  const totals = days.map(totalOf);
  const most = Math.max(...totals, 60_000);
  return (
    <View style={local.week}>
      {days.map((d, i) => {
        const name = i === days.length - 1 ? 'Today' : dayName(d.start, 'long');
        return (
          <Pressable
            key={d.start}
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${timeWords(totals[i])}`}
            accessibilityState={{ selected: i === at }}
            onPress={() => {
              feel('tap');
              onPick(i);
            }}
            style={local.column}
          >
            <View style={local.room}>
              <View style={[local.bar, { height: totals[i] ? Math.max(4, (totals[i] / most) * TALL) : 0 }, i !== at && local.other]} />
            </View>
            <Text numberOfLines={1} style={[local.day, i === at && local.chosen]}>{dayName(d.start, 'short')}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Settings → Screen time. */
export function ScreenTimeSettings() {
  const [days, setDays] = useState<DayTime[] | null>(null);
  const [may, setMay] = useState(() => !!LauncherKit?.hasUsageAccess?.());
  const [picked, setPicked] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const [service] = useService();
  const { apps } = useInstalledApps();
  useKept('appLimits');
  useEffect(() => {
    const look = () => {
      const on = !!LauncherKit?.hasUsageAccess?.();
      setMay(on);
      if (on) LauncherKit?.getScreenTimeAsync?.(7).then(setDays, noted('screen time'));
    };
    look();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => sub.remove();
  }, []);
  if (!may)
    return (
      <>
        <Card icons>
          <OneMoreStep subtitle="Tap, then allow usage access for Phone Themes" onPress={() => LauncherKit?.requestUsageAccess?.()} />
        </Card>
        <Footer>Then you see how long each app is used. It stays on this phone.</Footer>
      </>
    );
  if (!days?.length) return null;
  const at = picked ?? days.length - 1;
  const day = days[at];
  const isToday = at === days.length - 1;
  const average = averageOf(days);
  const limits = readLimits();
  const nameOf = (pkg: string) => apps.find((a) => a.packageName === pkg)?.label ?? pkg.split('.').pop() ?? pkg;
  const used = day.apps.filter((a) => a.ms >= 30_000);
  const today = days[days.length - 1].apps;
  const todayOf = (pkg: string) => today.find((a) => a.packageName === pkg)?.ms ?? 0;
  const limited = Object.keys(limits);
  return (
    <>
      <Card>
        <View style={local.head}>
          <Text style={local.which}>{isToday ? 'Today' : dayName(day.start, 'long')}</Text>
          <Text style={local.total}>{timeWords(totalOf(day))}</Text>
          <Text style={local.which}>
            {[`${day.unlocks} ${day.unlocks === 1 ? 'unlock' : 'unlocks'}`, average === null ? '' : `usually ${timeWords(average)}`].filter(Boolean).join(' · ')}
          </Text>
          <Week days={days} at={at} onPick={setPicked} />
        </View>
      </Card>
      {limited.length > 0 && (
        <>
          <Heading>Daily limits</Heading>
          <Card icons>
            {!service && <OneMoreStep subtitle={`Tap, then turn on ${SERVICE}`} />}
            {limited.map((pkg) => (
              <Row
                key={pkg}
                left={<SmallIcon packageName={pkg} />}
                title={nameOf(pkg)}
                subtitle={`${timeWords(todayOf(pkg))} today`}
                value={limitName(limits[pkg])}
                chevron
                onPress={() => askLimit(pkg, nameOf(pkg), todayOf(pkg))}
              />
            ))}
          </Card>
        </>
      )}
      <Heading>{isToday ? 'Apps today' : `Apps on ${dayName(day.start, 'long')}`}</Heading>
      <Card icons>
        {(all ? used : used.slice(0, FEW)).map((a) => (
          <Row
            key={a.packageName}
            left={<SmallIcon packageName={a.packageName} />}
            title={nameOf(a.packageName)}
            value={timeWords(a.ms)}
            chevron
            onPress={() => askLimit(a.packageName, nameOf(a.packageName), todayOf(a.packageName))}
          />
        ))}
        {!all && used.length > FEW && <Row title={`Show all ${used.length}`} onPress={() => setAll(true)} />}
        {!used.length && <Row title="No apps used" />}
      </Card>
      <Card icons>
        <Go page="limitApps" title="Limit another app" icon="hourglass" tint={TINTS.orange} />
      </Card>
      <Footer>Tap an app to give it a daily limit. When the time is up a page comes over the app; you can add 15 minutes or go on. Nothing of this leaves the phone.</Footer>
    </>
  );
}

/** Settings → Screen time → Limit another app. */
export function LimitApps() {
  useKept('appLimits');
  const { apps } = useInstalledApps();
  return <AppList ticks chosen={Object.keys(readLimits())} onPress={(pkg) => askLimit(pkg, apps.find((a) => a.packageName === pkg)?.label ?? 'App')} note="Tap an app to choose how long a day." />;
}

const local = themed(() => ({
  head: { paddingVertical: space.lg, gap: 2 },
  which: { color: DIM, fontSize: 15 },
  total: { color: INK, fontSize: 34, lineHeight: 42, fontWeight: '700', letterSpacing: -0.6 },
  week: { flexDirection: 'row', marginTop: space.lg },
  column: { flex: 1, alignItems: 'center', gap: 6 },
  room: { height: TALL, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end', borderBottomWidth: 1, borderBottomColor: LINE },
  bar: { width: 22, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: ACCENT },
  other: { opacity: 0.35 },
  day: { color: DIM, fontSize: 13 },
  chosen: { color: INK, fontWeight: '700' },
}));
