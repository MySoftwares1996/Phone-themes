import { useEffect } from 'react';
import { AppState } from 'react-native';

import { driveBuiltIn } from '../support/drive';

/** The home screen looks every two minutes, and when it comes back, whether an automatic backup is due (autoBackup.ts). */
export function useAutoBackup() {
  useEffect(() => {
    // Without Google Drive in this APK there is nothing to do, and nothing is loaded.
    if (!driveBuiltIn()) return;
    const look = () => void (require('../support/autoBackup') as typeof import('../support/autoBackup')).tick();
    // Not at the start: the home screen comes first.
    const first = setTimeout(look, 45_000);
    const every = setInterval(look, 120_000);
    const back = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => {
      clearTimeout(first);
      clearInterval(every);
      back.remove();
    };
  }, []);
}
