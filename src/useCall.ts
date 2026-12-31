import { askToConfirm } from './confirm';
import { useLauncherSettings } from './settings/LauncherSettings';
import { placeCall } from './widgets/people';

/** Calls, after asking when Settings says so: a name on the screen is easily brushed. `after`: the call was begun. */
export function useCall(after?: () => void) {
  const { askBeforeCalling } = useLauncherSettings().settings;
  return (number: string, who: string) => {
    const call = () => {
      placeCall(number);
      after?.();
    };
    if (!askBeforeCalling) return call();
    askToConfirm({ title: `Call ${who}?`, body: number, action: 'Call', onYes: call });
  };
}
