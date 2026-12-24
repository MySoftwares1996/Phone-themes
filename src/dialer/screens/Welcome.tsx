import React, {useState} from 'react';
import {View} from 'react-native';
import {Text} from '../../design/systemFont';
import {Aurora, Button, Glass} from '../components/ui';
import {AppIcon} from '../components/AppIcon';
import {Icon, IconName} from '../components/Icon';
import {Native} from '../native';
import {STARTUP, askAll} from '../permissions';
import {setPref} from '../prefs';
import {useTheme} from '../theme';

/** First-run setup, shown once: explains why, then asks for the default-dialer role and permissions together. */
export function Welcome({onDone}: {onDone: () => void}) {
  const t = useTheme();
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
    <View style={{flexDirection: 'row', paddingVertical: 12}}>
      <View style={{width: 40, height: 40, borderRadius: 12, backgroundColor: color, alignItems: 'center', justifyContent: 'center', marginRight: 14}}>
        <Icon name={icon} size={21} color="#fff" />
      </View>
      <View style={{flex: 1}}>
        <Text style={{color: t.text, fontSize: 16.5, fontWeight: '700'}}>{title}</Text>
        <Text style={{color: t.sub, marginTop: 2, fontSize: 14, lineHeight: 19}}>{body}</Text>
      </View>
    </View>
  );
  return (
    <View style={{flex: 1, backgroundColor: t.bg, justifyContent: 'space-between'}}>
      <Aurora />
      <View>
        <View style={{alignItems: 'center', paddingTop: 84, paddingBottom: 26}}>
          <View style={{borderRadius: 26, overflow: 'hidden', elevation: 8}}>
            <AppIcon size={104} />
          </View>
          <Text style={{color: t.text, fontSize: 32, fontWeight: '800', letterSpacing: -0.8, marginTop: 22}}>Welcome to Dialer</Text>
          <Text style={{color: t.sub, marginTop: 6, fontSize: 15.5}}>Two quick steps and you’re ready.</Text>
        </View>
        <Glass radius={26} style={{marginHorizontal: 18, paddingHorizontal: 18, paddingVertical: 8}}>
          {step('phoneFill', t.green, 'Make Dialer your phone app', 'So it can show the call screen, record calls and block numbers.')}
          {step('person', t.primary, 'Allow contacts & call history', 'Names and recent calls stay on your phone.')}
        </Glass>
      </View>
      <View style={{padding: 24}}>
        <Button label="Get Started" size="large" loading={busy} onPress={start} />
        <Button kind="plain" label="Not Now" onPress={finish} style={{marginTop: 8}} />
      </View>
    </View>
  );
}
