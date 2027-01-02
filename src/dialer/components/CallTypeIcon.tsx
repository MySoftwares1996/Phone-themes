import {Icon} from './Icon';
import {useTheme} from '../theme';
import {CALL_INCOMING, CALL_OUTGOING, isMissed} from '../logic/recents';

export function CallTypeIcon({type, size = 18}: {type: number; size?: number}) {
  const t = useTheme();
  const name = type === CALL_OUTGOING ? 'outgoing' : type === CALL_INCOMING ? 'incoming' : isMissed(type) ? 'missed' : 'incoming';
  return <Icon name={name} size={size} color={isMissed(type) ? t.missed : t.sub} strokeWidth={2.3} />;
}
