import {useState} from 'react';
import {View} from 'react-native';
import {Text} from '../../design/systemFont';
import {Button} from '../components/ui';
import {AppIcon} from '../components/AppIcon';
import {Icon, IconName} from '../components/Icon';
import {useFoot, useTopInset} from '../components/insets';
import {Native} from '../native';
import {STARTUP, askAll} from '../permissions';
import {setPref} from '../prefs';
import {useTheme} from '../theme';

/** First-run setup, shown once: explains why, then asks for the default-dialer role and permissions together. */
export function Welcome({onDone}: {onDone: () => void}) {
  const t = useTheme();
  const top = useTopInset();
  const foot = useFoot();
  const [busy, setBusy] = useState(false);
  const finish = () => {
    setPref('onboarded', true);
    onDone();
  };
  const start = async () => {
    setBusy(true);
    try {
      await Native.requestDefaultDialer().catch(() => false);
      await askAll(STARTUP);
    } finally {
      setBusy(false);
      finish();
    }
  };
  const step = (icon: IconName, color: string, title: string, body: string) => (
    <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 26}}>
      <View style={{width: 52, alignItems: 'center', marginRight: 14}}>
        <Icon name={icon} size={36} color={color} />
      </View>
      <View style={{flex: 1}}>
        <Text style={{color: t.text, fontSize: 17, fontWeight: '600'}}>{title}</Text>
        <Text style={{color: t.sub, marginTop: 1, fontSize: 16, lineHeight: 21}}>{body}</Text>
      </View>
    </View>
  );
  return (
    <View style={{flex: 1, backgroundColor: t.bg, justifyContent: 'space-between', paddingTop: top, paddingBottom: foot}}>
      <View style={{paddingHorizontal: 28}}>
        <View style={{alignItems: 'center', paddingTop: 48, paddingBottom: 14}}>
          <View style={{borderRadius: 24, overflow: 'hidden'}}>
            <AppIcon size={92} />
          </View>
          <Text style={{color: t.text, fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: -0.7, marginTop: 22, textAlign: 'center'}}>{'Welcome to\nDialer'}</Text>
        </View>
        {step('phoneFill', t.green, 'Make it your phone app', 'It can then show the call screen, record calls and block numbers.')}
        {step('personCircle', t.primary, 'Allow contacts and call history', 'Names and recent calls stay on your phone.')}
        {step('recordRing', t.red, 'Record calls', 'Start and stop from the call screen.')}
      </View>
      <View style={{paddingHorizontal: 24, paddingBottom: 14}}>
        <Button label="Continue" size="large" loading={busy} onPress={start} />
        <Button kind="plain" label="Not Now" onPress={finish} style={{marginTop: 6}} />
      </View>
    </View>
  );
}
