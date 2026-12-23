import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { Text } from '../../design/systemFont';

import { LauncherKit } from '../../../modules/launcher-kit';
import type { useOtaUpdates } from '../../hooks/useOtaUpdates';
import { ReportSheet } from '../../support/ReportSheet';
import { Divider, Row, styles } from './ui';

const MANUAL_TEXT = {
  idle: '',
  checking: 'Checking…',
  'up-to-date': 'You have the latest version.',
  downloaded: 'Update downloaded. It installs on its own.',
  error: 'Could not check. Are you online?',
};

/** The last crash, if any, so it can be sent and fixed, and the problem report. */
export function ReportSection() {
  const [problem, setProblem] = useState<{ time: number; text: string } | null>(null);
  const [report, setReport] = useState(false);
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
  return (
    <>
      {problem && (
        <>
          <Row
            title={`Last crash: ${new Date(problem.time).toLocaleString()}`}
            subtitle={problem.text.split('\n').slice(0, 6).join('\n')}
            onPress={() => {
              LauncherKit?.clearLastProblem();
              setProblem(null);
            }}
            right={<Text style={styles.valueWarn}>Clear</Text>}
          />
          <Divider />
        </>
      )}
      <Row
        title="Report a problem"
        icon="mail-outline"
        onPress={() => setReport(true)}
        chevron
      />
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
  if (!updates.supported) return null;
  const status = updates.manual !== 'checking' ? MANUAL_TEXT[updates.manual] : '';
  return (
    <>
      {updates.isUpdatePending ? (
        <Row title="Restart to update" icon="refresh" onPress={updates.apply} chevron />
      ) : (
        <Row
          title={updates.busy ? 'Checking…' : 'Check for updates'}
          icon="refresh"
          onPress={updates.busy ? undefined : updates.checkNow}
          subtitle={status || undefined}
          chevron={!updates.busy}
        />
      )}
      <Divider />
    </>
  );
}

/** The running version, in small text at the bottom of the page: information only. */
export function VersionNote({ updates }: { updates: ReturnType<typeof useOtaUpdates> }) {
  if (!updates.supported) return <Text style={styles.version}>Updates work in release builds of the app.</Text>;
  return (
    <Text style={styles.version}>
      Version {versionOf(updates)}
      {'\n'}
      {updates.channel ?? '–'} · {(updates.runtimeVersion ?? '–').slice(0, 8)}
    </Text>
  );
}
