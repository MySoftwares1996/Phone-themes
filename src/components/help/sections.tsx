import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { Text } from '../../design/systemFont';

import { LauncherKit } from '../../../modules/launcher-kit';
import type { useOtaUpdates } from '../../hooks/useOtaUpdates';
import { ReportSheet } from '../../support/ReportSheet';
import { Card, Row, styles, TINTS } from './ui';

const MANUAL_TEXT = {
  idle: '',
  checking: 'Checking…',
  'up-to-date': 'You have the latest version.',
  downloaded: 'Update downloaded.',
  error: 'Could not check. Are you online?',
};

/** The last crash, if any, so it can be sent and fixed. */
export function CrashCard() {
  const [problem, setProblem] = useState<{ time: number; text: string } | null>(null);
  useEffect(() => {
    const read = () => {
      try {
        // Only a complete record is shown (anything else must not take the whole Settings page down).
        const last = LauncherKit?.getLastProblem();
        setProblem(last && typeof last.text === 'string' && typeof last.time === 'number' ? last : null);
      } catch {
        // nothing to show
      }
    };
    const first = setTimeout(read, 0);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && read());
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, []);
  if (!problem) return null;
  return (
    <Card>
      <Row
        title={`Last crash: ${new Date(problem.time).toLocaleString()}`}
        subtitle={problem.text.split('\n').slice(0, 6).join('\n')}
        onPress={() => {
          LauncherKit?.clearLastProblem();
          setProblem(null);
        }}
        right={<Text style={styles.valueWarn}>Clear</Text>}
      />
    </Card>
  );
}

/** The row that opens the problem report. */
export function ReportRow() {
  const [report, setReport] = useState(false);
  return (
    <>
      <Row title="Report a problem" icon="mail" tint={TINTS.blue} onPress={() => setReport(true)} chevron />
      <ReportSheet visible={report} onClose={() => setReport(false)} />
    </>
  );
}

const versionOf = (updates: ReturnType<typeof useOtaUpdates>) =>
  updates.runningUpdateDate
    ? updates.runningUpdateDate.toLocaleDateString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : 'Built-in';

/** The row that looks for an update, or restarts into one already downloaded. */
export function UpdatesRow({ updates }: { updates: ReturnType<typeof useOtaUpdates> }) {
  const status = updates.manual !== 'checking' ? MANUAL_TEXT[updates.manual] : '';
  if (updates.isUpdatePending) {
    return <Row title="Restart to update" subtitle="An update is ready" icon="refresh" tint={TINTS.green} onPress={updates.apply} chevron />;
  }
  return (
    <Row
      title={updates.busy ? 'Checking…' : 'Check for updates'}
      icon="refresh"
      tint={TINTS.grey}
      onPress={updates.busy ? undefined : updates.checkNow}
      subtitle={status || undefined}
      chevron={!updates.busy}
    />
  );
}

/** The app and the running version, with the check for updates and the problem report. */
export function VersionCard({ updates }: { updates: ReturnType<typeof useOtaUpdates> }) {
  return (
    <>
      <Card>
        <View style={local.about}>
          <View style={[styles.iconBox, { backgroundColor: TINTS.violet }]}>
            <Ionicons name="layers" size={22} color="#FFFFFF" />
          </View>
          <Text style={styles.rowTitle}>Phone Themes</Text>
          <Text style={[styles.rowSubtitle, local.centre]}>
            {updates.supported
              ? `Version ${versionOf(updates)}\n${updates.channel ?? '–'} · ${(updates.runtimeVersion ?? '–').slice(0, 8)}`
              : 'Updates work in release builds of the app.'}
          </Text>
        </View>
      </Card>
      <Card icons>
        {updates.supported && <UpdatesRow updates={updates} />}
        <ReportRow />
      </Card>
    </>
  );
}

const local = StyleSheet.create({ about: { alignItems: 'center', gap: 6, paddingVertical: 20 }, centre: { textAlign: 'center' } });
