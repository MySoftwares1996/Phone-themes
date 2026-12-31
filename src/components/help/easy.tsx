import { useInstalledApps } from '../../hooks/useInstalledApps';
import { EASY_PLACES, easyApps } from '../../easy';
import { hasDialer } from '../../dialer/native';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { AppList, SmallIcon } from './AppList';
import { Go } from './Go';
import { useClosePage } from './nav';
import { Card, Footer, Heading, Row, SwitchRow, TINTS } from './ui';

export const easyTitle = (at: number) => `${EASY_PLACES[at]} place`;

/** Settings → Home screen → Easy mode. */
export function EasySettings() {
  const { settings, update } = useLauncherSettings();
  const { apps, defaults } = useInstalledApps();
  const shown = easyApps(apps, defaults, settings.easyApps, hasDialer && settings.dialer);
  return (
    <>
      <Card icons>
        <SwitchRow title="Easy mode" subtitle="Big icons, big words, only the main apps" icon="happy" tint={TINTS.green} value={settings.easyMode} onValueChange={(easyMode) => update({ easyMode })} />
      </Card>
      <Footer>Your widgets and icons are kept. Turn it off, and they are back.</Footer>
      <Heading>Big apps</Heading>
      <Card icons>
        {EASY_PLACES.map((place, i) => {
          const item = shown.find((e) => e.place === place);
          return <Go key={place} page="easyApp" at={i} title={place} value={item?.label} left={item?.app && <SmallIcon packageName={item.app.packageName} />} icon="apps" tint={TINTS.grey} />;
        })}
      </Card>
      <Heading>People</Heading>
      <Footer>The first three people with a star in your contacts. SOS calls the number on your Emergency card, or 112.</Footer>
      <Card icons>
        <Go page="emergency" title="Emergency card" icon="medkit" tint={TINTS.red} />
      </Card>
    </>
  );
}

/** The app for one of the big places. */
export function EasyPlace({ at }: { at: number }) {
  const { settings, update } = useLauncherSettings();
  const close = useClosePage();
  const choose = (pkg: string) => {
    update({ easyApps: EASY_PLACES.map((_, i) => (i === at ? pkg : (settings.easyApps[i] ?? ''))) });
    close();
  };
  return (
    <AppList
      chosen={[settings.easyApps[at] ?? '']}
      onPress={choose}
      before={
        <Card>
          <Row title="Automatic" subtitle={`Your phone’s app for ${EASY_PLACES[at].toLowerCase()}`} onPress={() => choose('')} />
        </Card>
      }
    />
  );
}
