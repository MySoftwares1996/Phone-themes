import React from 'react';
import {Icon} from './Icon';
import {useTheme} from '../theme';
import {CALL_INCOMING, CALL_OUTGOING, isMissed} from '../logic/recents';

export function CallTypeIcon({type, size = 18}: {type: number; size?: number}) {
  const t = useTheme();
  const name = type === CALL_OUTGOING ? 'outgoing' : type === CALL_INCOMING ? 'incoming' : isMissed(type) ? 'missed' : 'incoming';
  const color = isMissed(type) ? t.missed : type === CALL_OUTGOING ? t.primary : t.green;
  return <Icon name={name} size={size} color={color} />;
}
