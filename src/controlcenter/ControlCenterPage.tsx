import { useState } from 'react';

import { LauncherKit } from '../../modules/launcher-kit';
import { AnywhereSwitch, CentreSwitch } from '../components/help/alerts';
import { Choice } from '../components/help/choice';
import { Go } from '../components/help/Go';
import { KeptSwitch } from '../components/help/service';
import { SlideRow } from '../components/help/SlideRow';
import { Card, Footer, TINTS } from '../components/help/ui';
import { useInstalledApps } from '../hooks/useInstalledApps';
import { PANEL_BLURS, PANEL_CLEAR_MAX } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { look, saveTiles, withMoreShortcuts } from './Controls';
import { readGlass } from './glass';
import { controlCenter, readSaved, writeSaved } from './native';
import { TileEditor } from './Tiles';

const BLURS = { light: 'Light', medium: 'Medium', strong: 'Strong' } as const;

/** Settings → Control Center. */
export function ControlCenterPage() {
  const { settings, update } = useLauncherSettings();
  const [clear, setClear] = useState<number | null>(null);
  const [frost, setFrost] = useState(() => readGlass(readSaved('glass')));
  return (
    <>
      <Card icons>
        <CentreSwitch which="controlCenter" />
        <AnywhereSwitch />
      </Card>
      {!settings.controlCenter && <Footer>Your phone’s own quick settings open instead.</Footer>}
      <Card icons>
        <Go page="buttons" title="Buttons" subtitle="Add, move or remove" icon="grid" tint={TINTS.blue} />
        {LauncherKit?.supportsVolumeKeys?.() && <KeptSwitch name="volumeKeys" service title="Volume keys" subtitle="A glass bar instead of the phone’s own" icon="volume-high" tint={TINTS.red} />}
        {LauncherKit?.supportsExtraDim?.() && <KeptSwitch name="extraDimAuto" off service title="Extra dim in the dark" subtitle="By itself, with auto brightness on" icon="moon-outline" tint={TINTS.blue} />}
      </Card>
      <Card>
        <SlideRow title="Frosted glass" value={frost} onChange={setFrost} onEnd={() => writeSaved('glass', frost)} />
      </Card>
      <Footer>How milky the buttons are.</Footer>
      <Card>
        <Choice title="Blur behind it" options={PANEL_BLURS} value={settings.panelBlur} name={(b) => BLURS[b]} onChange={(panelBlur) => update({ panelBlur })} />
        <SlideRow
          title="See-through"
          value={(clear ?? settings.panelClear) / PANEL_CLEAR_MAX}
          onChange={(v) => setClear(Math.round(v * PANEL_CLEAR_MAX * 100) / 100)}
          onEnd={() => {
            if (clear !== null) update({ panelClear: clear });
            setClear(null);
          }}
        />
      </Card>
      <Footer>Both are for the Notification Center too.</Footer>
    </>
  );
}

/** Settings → Control Center → Buttons: which there are, and in what order. */
export function ButtonsPage() {
  const cc = controlCenter!;
  const [state] = useState(() => cc.getState());
  const [tiles, setTiles] = useState(() => withMoreShortcuts().tiles);
  const { apps } = useInstalledApps();
  const appName = (pkg: string) => apps.find((a) => a.packageName === pkg)?.label ?? 'App';
  return <TileEditor tiles={tiles} look={(id) => look(id, state, appName)} onChange={(next) => setTiles(saveTiles(next).tiles)} />;
}
