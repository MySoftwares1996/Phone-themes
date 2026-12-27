import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { Text } from '../../design/systemFont';

import { LauncherKit } from '../../../modules/launcher-kit';
import type { useOtaUpdates } from '../../hooks/useOtaUpdates';
import { Card, Row, styles, TINTS } from './ui';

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

const versionOf = (updates: ReturnType<typeof useOtaUpdates>) =>
  updates.runningUpdateDate
    ? updates.runningUpdateDate.toLocaleDateString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : 'Built-in';

/** The app and the running version, at the top of the page: information only. */
export function VersionCard({ updates }: { updates: ReturnType<typeof useOtaUpdates> }) {
  return (
    <Card>
      <Row
        title="Phone Themes"
        subtitle={
          updates.supported
            ? `Version ${versionOf(updates)}\n${updates.channel ?? '–'} · ${(updates.runtimeVersion ?? '–').slice(0, 8)}`
            : 'Updates work in release builds of the app.'
        }
        icon="layers"
        tint={TINTS.violet}
      />
    </Card>
  );
}
