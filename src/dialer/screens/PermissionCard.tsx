import {View} from 'react-native';
import {Text} from '../../design/systemFont';
import {Button} from '../components/ui';
import {Icon} from '../components/Icon';
import {useTheme} from '../theme';

/** A missing-permission explanation with a one-tap action (grant, or open settings if blocked). */
export function PermissionCard({title, body, blocked, onPress}: {title: string; body: string; blocked: boolean; onPress: () => void}) {
  const t = useTheme();
  return (
    <View style={{margin: 16, paddingHorizontal: 24, paddingVertical: 28, borderRadius: 30, backgroundColor: t.dark ? t.card : t.round, alignItems: 'center'}}>
      <View style={{width: 60, height: 60, borderRadius: 30, backgroundColor: t.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 14}}>
        <Icon name="lock" size={28} color={t.primary} />
      </View>
      <Text style={{color: t.text, fontSize: 21, fontWeight: '700', textAlign: 'center'}}>{title}</Text>
      <Text style={{color: t.sub, marginTop: 6, marginBottom: 20, fontSize: 16, lineHeight: 22, textAlign: 'center'}}>{body}</Text>
      <Button label={blocked ? 'Open App Settings' : 'Allow Access'} onPress={onPress} />
    </View>
  );
}
