import { hasDialer } from '../../dialer/native';
import { launchIntent } from '../../launch';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { noted } from '../../support/errorLog';
import { Card, Row, SwitchRow, TINTS } from './ui';

/** Settings → Dialer: whether the built-in phone app is used, and the question before a call. */
export function CallSettings() {
  const { settings, update } = useLauncherSettings();
  return (
    <Card icons>
      {hasDialer && (
        <SwitchRow
          title="Built-in phone app"
          subtitle={settings.dialer ? 'The phone button opens it' : 'The phone button opens your phone’s own app'}
          icon="call"
          tint={TINTS.green}
          value={settings.dialer}
          onValueChange={(dialer) => update({ dialer })}
        />
      )}
      {hasDialer && !settings.dialer && (
        <Row
          title="Default phone app"
          subtitle="If calls still show this app’s screen"
          icon="swap-horizontal"
          tint={TINTS.grey}
          onPress={() => void launchIntent('android.settings.MANAGE_DEFAULT_APPS_SETTINGS').catch(noted('default apps'))}
          chevron
        />
      )}
      <SwitchRow
        title="Ask before calling"
        subtitle="So that a stray tap calls nobody"
        icon="help"
        tint={TINTS.blue}
        value={settings.askBeforeCalling}
        onValueChange={(askBeforeCalling) => update({ askBeforeCalling })}
      />
    </Card>
  );
}
