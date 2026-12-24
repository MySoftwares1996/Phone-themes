import React from 'react';
import {View} from 'react-native';
import {Text} from '../../design/systemFont';
import {Button, Glass} from '../components/ui';
import {Icon} from '../components/Icon';
import {useTheme} from '../theme';

/** A missing-permission explanation with a one-tap action (grant, or open settings if blocked). */
export function PermissionCard({title, body, blocked, onPress}: {title: string; body: string; blocked: boolean; onPress: () => void}) {
  const t = useTheme();
  return (
    <Glass radius={26} style={{margin: 16, padding: 20}}>
      <View style={{width: 46, height: 46, borderRadius: 23, backgroundColor: t.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 12}}>
        <Icon name="lock" size={22} color={t.primary} />
      </View>
      <Text style={{color: t.text, fontSize: 19, fontWeight: '700'}}>{title}</Text>
      <Text style={{color: t.sub, marginTop: 6, marginBottom: 16, fontSize: 14.5, lineHeight: 20}}>{body}</Text>
      <View style={{alignItems: 'flex-start'}}>
        <Button label={blocked ? 'Open App Settings' : 'Allow Access'} onPress={onPress} />
      </View>
    </Glass>
  );
}
