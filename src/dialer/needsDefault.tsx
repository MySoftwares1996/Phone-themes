import React, {useCallback, useState} from 'react';
import {Text} from '../design/systemFont';
import {Dialog} from './components/ui';
import {Native} from './native';
import {useTheme} from './theme';

/**
 * Some actions (blocking numbers, editing the call log) only work for the default phone app.
 * `run(action)` runs it right away if Dialer is the default; otherwise it explains, offers
 * "Make default", and runs the action once the user accepts. Render `dialog` somewhere in the tree.
 */
export function useNeedsDefault() {
  const t = useTheme();
  const [pending, setPending] = useState<(() => void) | null>(null);
  const run = useCallback(async (action: () => void) => {
    if (await Native.isDefaultDialer()) action();
    else setPending(() => action);
  }, []);
  const dialog = (
    <Dialog
      visible={pending !== null}
      title="Default phone app"
      confirm="Make default"
      onCancel={() => setPending(null)}
      onConfirm={async () => {
        const action = pending;
        setPending(null);
        if (await Native.requestDefaultDialer()) action?.();
      }}>
      <Text style={{color: t.text}}>Make Dialer your default phone app to do this.</Text>
    </Dialog>
  );
  return {run, dialog};
}
