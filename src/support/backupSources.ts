import { requireOptionalNativeModule } from 'expo';
import { File, Paths } from 'expo-file-system';

import { noted } from './errorLog';
import { phoneSources, type Sources } from './wholeBackup';

/** The theme's folder as its photos are named in its settings (Expo's older file module names it so). */
function folder(): string | null {
  const old = requireOptionalNativeModule<{ documentDirectory?: string }>('ExponentFileSystem')?.documentDirectory;
  const uri = old || Paths?.document?.uri;
  return uri ? uri.replace(/\/?$/, '/') : null;
}

export function sources(): Sources {
  const at = folder();
  return phoneSources(at, {
    read: (name) => {
      try {
        const f = new File(`${at}${name}`);
        if (!f.exists) return null;
        return { base64: f.base64Sync(), size: f.size ?? 0 };
      } catch (e) {
        noted('Backup')(e);
        return null;
      }
    },
    write: async (name, base64) => {
      try {
        await new File(`${at}${name}`).write(base64, { encoding: 'base64' });
      } catch (e) {
        noted('Backup')(e);
      }
    },
  });
}

