import { useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import type { useOtaUpdates } from '../../hooks/useOtaUpdates';
import { buildFeatureChecks } from '../../settings/health';
import { ReportSheet } from '../../support/ReportSheet';
import { BLUE, Divider, GREEN, Row, Section, styles } from './ui';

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
        const last = LauncherKit?.getLastProblem?.();
        setProblem(last && typeof last.text === 'string' && typeof last.time === 'number' ? last : null);
      } catch {
        // older build: nothing to show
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
    <Section title="Something wrong?" footer="You see the whole report first, and you choose where it goes.">
      {problem && (
        <>
          <Row
            icon="bug"
            color="#FF453A"
            title={`Last crash: ${new Date(problem.time).toLocaleString()}`}
            subtitle={problem.text.split('\n').slice(0, 6).join('\n')}
            onPress={() => {
              LauncherKit?.clearLastProblem?.();
              setProblem(null);
            }}
            right={<Text style={styles.valueWarn}>Clear</Text>}
          />
          <Divider />
        </>
      )}
      <Row
        icon="paper-plane"
        color="#0A84FF"
        title="Send report to Claude"
        subtitle="App version, phone model, permissions and errors. Nothing personal."
        onPress={() => setReport(true)}
        chevron
      />
      <ReportSheet visible={report} onClose={() => setReport(false)} />
    </Section>
  );
}

export function UpdatesSection({ updates }: { updates: ReturnType<typeof useOtaUpdates> }) {
  if (!updates.supported) {
    return (
      <Section title="App updates">
        <Row icon="cloud-download" color={BLUE} title="Updates" subtitle="Work in release builds of the app." />
      </Section>
    );
  }
  const version = updates.runningUpdateDate
    ? updates.runningUpdateDate.toLocaleDateString([], {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Built-in';
  const status = updates.manual !== 'checking' ? MANUAL_TEXT[updates.manual] : '';
  return (
    <Section title="App updates" footer={status || 'Updates download and install on their own, no restart prompt.'}>
      <Row icon="sparkles" color="#5E5CE6" title="Version" right={<Text style={styles.value}>{version}</Text>} />
      <Divider />
      <Row
        icon="hardware-chip"
        color="#8E8E93"
        title="Runtime"
        right={
          <Text style={styles.value}>
            {updates.channel ?? '–'} · {(updates.runtimeVersion ?? '–').slice(0, 8)}
          </Text>
        }
      />
      <Divider />
      {updates.isUpdatePending ? (
        <Row icon="refresh" color={GREEN} title="Restart to update" onPress={updates.apply} chevron />
      ) : (
        <Row
          icon="cloud-download"
          color={BLUE}
          title={updates.busy ? 'Checking…' : 'Check for updates'}
          onPress={updates.busy ? undefined : updates.checkNow}
          chevron={!updates.busy}
        />
      )}
    </Section>
  );
}

/** What the installed app (APK) lacks, if anything. Nothing to show when it has everything. */
export function MissingFeaturesSection() {
  const missing = buildFeatureChecks().filter((f) => !f.available);
  if (!missing.length) return null;
  return (
    <Section title="Needs a newer app" footer="Install the newest app (APK) once and these switch on.">
      {missing.map((f, i) => (
        <View key={f.id}>
          {i > 0 && <Divider />}
          <Row
            icon="download"
            color={f.inLatestApp ? '#FF9F0A' : '#8E8E93'}
            title={f.title}
            right={<Text style={f.inLatestApp ? styles.valueWarn : styles.value}>{f.inLatestApp ? 'Install app' : 'Next app'}</Text>}
          />
        </View>
      ))}
    </Section>
  );
}
