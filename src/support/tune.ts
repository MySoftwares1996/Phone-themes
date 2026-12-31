import { LauncherKit } from '../../modules/launcher-kit';

/** Fine settings of the phone's side for the recent apps and the way apps open (`RecentList.tune`). `undefined`: as it is made there. */
export function tune(part: Record<string, number | boolean | undefined>) {
  try {
    const had = LauncherKit?.getSetting('recentsTune') || '{}';
    const now = JSON.stringify({ ...(JSON.parse(had) as object), ...part });
    if (now !== had) LauncherKit?.setSetting('recentsTune', now);
  } catch {
    // Something else was kept there: it is left alone.
  }
}
