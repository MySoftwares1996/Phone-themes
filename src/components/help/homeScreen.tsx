import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View } from 'react-native';

import { LauncherKit, type InstalledApp } from '../../../modules/launcher-kit';
import { dockShortcuts } from '../../apps';
import { controlCenter } from '../../controlcenter/native';
import { canLock } from '../../doubleTap';
import { Resizing } from '../../design/Fading';
import { Text } from '../../design/systemFont';
import { space } from '../../design/tokens';
import { hasDialer } from '../../dialer/native';
import { useInstalledApps } from '../../hooks/useInstalledApps';
import { launchIntent } from '../../launch';
import { hasMessages } from '../../messages/native';
import { hasNight, readNight } from '../../night';
import { themed } from '../../pixel/md';
import { hiddenRecents, lockedRecents, OWN_APPS, toggleHiddenRecent, toggleLocked } from '../../recents';
import { backdropOf } from '../../scenery';
import {
  CORNER, DOCK_SLOTS, DRAWER_VIEWS, FONT_CHOICES, GRID_COLUMNS, GRID_ROWS, GROUP_COLUMNS, ICON_DP, ICON_SHAPES, ICON_SIZES,
  WIDGET_STYLES, WORK_FROM, WORK_TO, type HomeOptions,
} from '../../settings/homeOptions';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { noted } from '../../support/errorLog';
import { Shell } from '../../widgets/parts/shared';
import { AppIcon } from '../AppIcon';
import { HomeBackdrop } from '../HomeBackdrop';
import { IconImage, useAppIcon } from '../InstalledAppIcon';
import { AppList, SmallIcon } from './AppList';
import { Choice } from './choice';
import { Go } from './Go';
import { useClosePage } from './nav';
import { KeptSwitch, OneMoreStep, openService, SERVICE, useService } from './service';
import { SlideRow } from './SlideRow';
import { Card, Footer, Row, SwitchRow, TINTS } from './ui';

const SHAPES: Record<HomeOptions['iconShape'], string> = { system: 'Original', circle: 'Circle', rounded: 'Rounded', squircle: 'Soft square', square: 'Square' };
const SIZES: Record<HomeOptions['iconSize'], string> = { small: 'Small', medium: 'Medium', large: 'Large' };
const FONTS: Record<HomeOptions['font'], string> = { phone: 'Phone', narrow: 'Narrow', classic: 'Classic', typewriter: 'Typewriter', casual: 'Casual' };
const FAMILIES: Record<HomeOptions['font'], string> = { phone: 'sans-serif', narrow: 'sans-serif-condensed', classic: 'serif', typewriter: 'monospace', casual: 'casual' };
const VIEWS: Record<HomeOptions['drawerView'], string> = { library: 'App Library', all: 'All apps' };
const STYLES: Record<HomeOptions['widgetStyle'], string> = { glass: 'Glass', solid: 'Solid', clear: 'Clear' };
const PLACES = ['First', 'Second', 'Third', 'Fourth'];
const onOff = (on: boolean) => (on ? 'On' : 'Off');

/** The home screen's background as it is now, behind the small previews. */
const Backdrop = () => {
  const { settings } = useLauncherSettings();
  return <HomeBackdrop {...backdropOf(settings, new Date())} tall={120} />;
};

/** The app that opens from one of the bottom places: the one chosen, or the phone's own. */
function useDock() {
  const { settings } = useLauncherSettings();
  const { apps, defaults } = useInstalledApps();
  const find = (pkg?: string | null) => (pkg ? apps.find((a) => a.packageName === pkg) : undefined);
  return dockShortcuts.map((shortcut, i) => {
    const dialer = shortcut.key === 'phone' && hasDialer && settings.dialer;
    const own = dialer ? undefined : find(defaults[shortcut.key]);
    const app = find(settings.dock[i]) ?? own;
    return { shortcut, app, name: app?.label ?? shortcut.label, ownName: own?.label ?? shortcut.label };
  });
}

function Sample({ app, size }: { app: InstalledApp; size: number }) {
  const { settings } = useLauncherSettings();
  const corner = CORNER[settings.iconShape];
  const icon = useAppIcon(app.packageName, corner);
  return icon ? <IconImage uri={icon} size={size} corner={corner} /> : <View style={{ width: size, height: size }} />;
}

/** The icons of the home screen as they will look, in the chosen shape, size, colour and font. */
function IconPreview() {
  const { settings } = useLauncherSettings();
  const size = ICON_DP[settings.iconSize];
  return (
    <View accessible accessibilityLabel="Preview" style={local.preview}>
      <Backdrop />
      {useDock().map(({ shortcut, app, name }) => (
        <View key={shortcut.key} style={local.sample}>
          <View style={local.tile}>
            <Resizing size={size}>{app ? <Sample app={app} size={size} /> : <View pointerEvents="none"><AppIcon shortcut={shortcut} tileSize={size} /></View>}</Resizing>
          </View>
          <Text numberOfLines={1} style={local.label}>{name}</Text>
        </View>
      ))}
    </View>
  );
}

/** Settings → Home screen. */
export function HomeSettings() {
  const { settings, update } = useLauncherSettings();
  const [service] = useService();
  const shape = (s: HomeOptions['iconShape']) => (
    <View style={[local.shape, { borderRadius: 36 * CORNER[s] }]}>{s === 'system' && <Ionicons name="logo-android" size={20} color="#FFFFFF" />}</View>
  );
  return (
    <>
      <IconPreview />
      <Card icons>
        <Go page="easy" title="Easy mode" subtitle="Big icons, big words, only the main apps" value={onOff(settings.easyMode)} icon="happy" tint={TINTS.green} />
      </Card>
      <Card icons>
        <Choice title="Icon shape" icon="shapes" tint={TINTS.blue} options={ICON_SHAPES} value={settings.iconShape} name={(s) => SHAPES[s]} picture={shape} onChange={(iconShape) => update({ iconShape })} />
        <Choice
          title="Icon size"
          icon="resize"
          tint={TINTS.violet}
          options={ICON_SIZES}
          value={settings.iconSize}
          name={(s) => SIZES[s]}
          onChange={(iconSize) => update({ iconSize })}
        />
        <Choice
          title="Icon colour"
          note="One colour: every icon in your phone’s own colour"
          icon="color-fill"
          tint={TINTS.purple}
          options={['Original', 'One colour'] as const}
          value={settings.themedIcons ? 'One colour' : 'Original'}
          onChange={(v) => update({ themedIcons: v === 'One colour' })}
        />
        <Choice title="Font" icon="text" tint={TINTS.orange} options={FONT_CHOICES} value={settings.font} name={(f) => FONTS[f]} font={(f) => FAMILIES[f]} onChange={(font) => update({ font })} />
      </Card>
      <Card icons>
        <Go page="dock" title="Bottom icons" icon="ellipsis-horizontal" tint={TINTS.green} />
        <SwitchRow
          title="Search bar"
          subtitle={settings.appDrawer ? undefined : 'Stays while the app drawer is off'}
          icon="search"
          tint={TINTS.grey}
          value={settings.searchBar || !settings.appDrawer}
          onValueChange={(searchBar) => update({ searchBar })}
        />
        <KeptSwitch name="oneHandPull" title="One-hand pull" subtitle="Swipe down on the bottom icons: the top comes to your thumb" icon="hand-left" tint={TINTS.teal} />
        {canLock() && (
          <SwitchRow
            title="Double tap to lock"
            subtitle="Tap an empty place twice"
            icon="lock-closed"
            tint={TINTS.dark}
            value={settings.doubleTapLock}
            onValueChange={(doubleTapLock) => {
              update({ doubleTapLock });
              if (doubleTapLock && !service) openService();
            }}
          />
        )}
        {canLock() && settings.doubleTapLock && !service && <OneMoreStep />}
      </Card>
      <Card icons>
        <Go page="drawer" title="App drawer" value={onOff(settings.appDrawer)} icon="apps" tint={TINTS.cyan} />
        <Go page="recents" title="Recent apps" value={onOff(settings.recentApps)} icon="copy" tint={TINTS.violet} />
        <Go page="work" title="Work screen" value={onOff(settings.workScreen)} icon="briefcase" tint={TINTS.teal} />
        {hasNight() && <Go page="night" title="Night routine" subtitle="Quiet and dark by itself" value={onOff(readNight().on)} icon="moon" tint={TINTS.violet} />}
        {!!controlCenter && <SwitchRow title="Earphones card" subtitle="Your music, as earphones connect" icon="headset" tint={TINTS.blue} value={settings.earCard} onValueChange={(earCard) => update({ earCard })} />}
      </Card>
    </>
  );
}

/** Settings → Home screen → Bottom icons: which app each of them opens. */
export function DockSettings() {
  return (
    <>
      <Card icons>
        {useDock().map(({ shortcut, app, name }, i) => (
          <Go
            key={shortcut.key}
            page="dockApp"
            at={i}
            title={`${PLACES[i]} icon`}
            value={name}
            left={app ? <SmallIcon packageName={app.packageName} /> : <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={[local.small, shortcut.key !== 'phone' && local.sign]}><AppIcon shortcut={shortcut} tileSize={36} /></View>}
          />
        ))}
      </Card>
      <Footer>From left to right, at the foot of the home screen.</Footer>
    </>
  );
}

export const dockTitle = (at: number) => `${PLACES[at]} icon`;

/** The app for one of the bottom places. */
export function DockApp({ at }: { at: number }) {
  const { settings, update } = useLauncherSettings();
  const close = useClosePage();
  const { shortcut, ownName } = useDock()[at];
  const choose = (pkg: string) => {
    update({ dock: Array.from({ length: DOCK_SLOTS }, (_, i) => (i === at ? pkg : (settings.dock[i] ?? ''))) });
    close();
  };
  return (
    <AppList
      chosen={[settings.dock[at] ?? '']}
      onPress={choose}
      before={
        <Card>
          <Row title={ownName} subtitle={`Your phone’s own ${shortcut.label.toLowerCase()} app`} right={!settings.dock[at] && <Ionicons name="checkmark" size={22} color={TINTS.blue} />} onPress={() => choose('')} />
        </Card>
      }
    />
  );
}

/** Settings → Home screen → App drawer: what a swipe up shows. */
export function DrawerSettings() {
  const { settings, update } = useLauncherSettings();
  const { apps } = useInstalledApps();
  const hidden = apps.filter((a) => settings.hidden.includes(a.packageName)).length;
  const library = settings.drawerView === 'library';
  return (
    <>
      <Card icons>
        <SwitchRow title="App drawer" subtitle="Swipe up to see every app" icon="apps" tint={TINTS.cyan} value={settings.appDrawer} onValueChange={(appDrawer) => update({ appDrawer })} />
      </Card>
      {!settings.appDrawer && <Footer>Swipe up does nothing now. Open apps with the Search button on the home screen.</Footer>}
      {settings.appDrawer && (
        <Card>
          <Choice title="Layout" note="App Library sorts your apps into groups. All apps is one list from A to Z." options={DRAWER_VIEWS} value={settings.drawerView} name={(v) => VIEWS[v]} onChange={(drawerView) => update({ drawerView })} />
          {library ? (
            <Choice title="Apps in a row" note="In an open group" options={GROUP_COLUMNS} value={settings.groupColumns} onChange={(groupColumns) => update({ groupColumns })} />
          ) : (
            <Choice title="Apps in a row" options={GRID_COLUMNS} value={settings.columns} onChange={(columns) => update({ columns })} />
          )}
          {!library && <Choice title="Rows on one screen" options={GRID_ROWS} value={settings.rows} onChange={(rows) => update({ rows })} />}
        </Card>
      )}
      <Card>
        <SwitchRow title="Suggested apps" subtitle="The apps you use at this time of day, first" value={settings.suggestions} onValueChange={(suggestions) => update({ suggestions })} />
        <Go page="hidden" title="Hidden apps" value={hidden ? String(hidden) : 'None'} />
      </Card>
    </>
  );
}

/** Which apps are kept out of the app drawer and search. */
export function HiddenApps() {
  const { settings, update } = useLauncherSettings();
  return (
    <AppList
      ticks
      note="Ticked apps are left out of the app drawer and search. They stay on the phone."
      before={
        <Card>
          <SwitchRow
            title="Hidden folder"
            subtitle="At the end of the app drawer. Opens with your fingerprint or screen lock"
            value={settings.hiddenFolder}
            onValueChange={(hiddenFolder) => update({ hiddenFolder })}
          />
        </Card>
      }
      chosen={settings.hidden}
      onPress={(pkg) => update({ hidden: settings.hidden.includes(pkg) ? settings.hidden.filter((p) => p !== pkg) : [...settings.hidden, pkg] })}
    />
  );
}

/** Apps with a mark on the list of recent apps, to take it off again. */
function Marked({ note, list, word, onPress }: { note: string; list: readonly string[]; word: string; onPress: (packageName: string) => void }) {
  const { apps } = useInstalledApps();
  const known = list.flatMap((p) => [...apps, ...OWN_APPS].find((a) => a.packageName === p) ?? []);
  if (!known.length) return null;
  return (
    <>
      <Card icons>
        {known.map((app) => (
          <Row key={app.packageName} title={app.label} left={<SmallIcon packageName={app.packageName} />} value={word} label={`${word} ${app.label}`} onPress={() => onPress(app.packageName)} />
        ))}
      </Card>
      <Footer>{note}</Footer>
    </>
  );
}

/** Settings → Home screen → Recent apps. */
export function RecentsSettings() {
  const { settings, update } = useLauncherSettings();
  // Asked again each time the page is drawn: useService draws it on the way back from Android's settings.
  const [service] = useService();
  const usage = !!LauncherKit?.hasUsageAccess?.();
  const inPlace = settings.replaceRecents;
  const [marks, setMarks] = useState(() => ({ locked: lockedRecents(), hidden: hiddenRecents() }));
  const change = (mark: (packageName: string) => void) => (packageName: string) => {
    mark(packageName);
    setMarks({ locked: lockedRecents(), hidden: hiddenRecents() });
  };
  return (
    <>
    <Card icons>
      <SwitchRow title="Recent apps" subtitle="Swipe up and hold" icon="copy" tint={TINTS.violet} value={settings.recentApps} onValueChange={(recentApps) => update({ recentApps })} />
      {!!LauncherKit?.setRecentsOverride && (
        <SwitchRow
          title="In every app too"
          subtitle="Instead of your phone’s own"
          icon="layers"
          tint={TINTS.blue}
          value={inPlace}
          onValueChange={(on) => {
            update({ replaceRecents: on });
            // One of Android's pages at a time; the other is offered below.
            if (!on) return;
            if (!usage) LauncherKit?.requestUsageAccess?.();
            else if (!service) LauncherKit?.openLockServiceSettings();
          }}
        />
      )}
      {inPlace && !usage && <OneMoreStep subtitle="Tap, then allow usage access for Phone Themes" onPress={() => LauncherKit?.requestUsageAccess?.()} />}
      {inPlace && !service && <OneMoreStep title={usage ? 'One more step' : 'And another'} subtitle={`Tap, then turn on ${SERVICE}`} />}
    </Card>
    <Footer>Swipe a card up to close the app, or down to lock it. Touch and hold it for more.</Footer>
    <Marked list={marks.locked} word="Unlock" note="Locked: these stay when you tap Close all." onPress={change(toggleLocked)} />
    <Marked list={marks.hidden} word="Show" note="Hidden: their cards show no picture of the app." onPress={change(toggleHiddenRecent)} />
    <Card icons>
      <Row title="All apps on the phone" subtitle="Your phone’s own list" icon="apps" tint={TINTS.blue} onPress={() => void launchIntent('android.settings.APPLICATION_SETTINGS').catch(noted('Settings'))} chevron />
    </Card>
    </>
  );
}

const hour = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

/** Settings → Home screen → Work screen. */
export function WorkSettings() {
  const { settings, update } = useLauncherSettings();
  return (
    <>
      <Card icons>
        <SwitchRow title="Work screen" subtitle="Second screen first in work hours" icon="briefcase" tint={TINTS.teal} value={settings.workScreen} onValueChange={(workScreen) => update({ workScreen })} />
      </Card>
      {settings.workScreen && (
        <Card>
          <Choice title="From" options={WORK_FROM} value={settings.workFrom} name={hour} onChange={(workFrom) => update({ workFrom })} />
          <Choice title="To" options={WORK_TO} value={settings.workTo} name={hour} onChange={(workTo) => update({ workTo })} />
          <SwitchRow title="Saturday too" value={settings.workSaturday} onValueChange={(workSaturday) => update({ workSaturday })} />
        </Card>
      )}
    </>
  );
}

/** Settings → Widgets: how the home screen's widgets look, and more of them. */
export function WidgetSettings({ onAdd }: { onAdd: () => void }) {
  const { settings, update } = useLauncherSettings();
  // Seen on the preview while the finger moves; kept once it is let go.
  const [shade, setShade] = useState<number | null>(null);
  const dark = shade ?? settings.widgetShade;
  const glass = settings.widgetStyle === 'glass';
  return (
    <>
      <View accessible accessibilityLabel="Preview" style={local.preview}>
        <Backdrop />
        <Shell width={220} height={104} label="Weather" editing style={[local.widget, glass && { backgroundColor: `rgba(18,22,34,${dark})` }]}>
          <View>
            <Text style={local.widgetBig}>28°</Text>
            <Text style={local.widgetSmall}>Sunny</Text>
          </View>
          <Ionicons name="sunny" size={44} color="#FFD60A" />
        </Shell>
      </View>
      <Card icons>
        <Row title="Add widgets" icon="add" tint={TINTS.green} onPress={onAdd} chevron />
        {hasMessages && <Go page="money" title="Money card" subtitle="What you spent this month" icon="wallet" tint={TINTS.green} />}
      </Card>
      <Card>
        <Choice title="Widget style" options={WIDGET_STYLES} value={settings.widgetStyle} name={(s) => STYLES[s]} onChange={(widgetStyle) => update({ widgetStyle })} />
        {glass && (
          <SlideRow
            title="Darkness"
            value={dark}
            onChange={(v) => setShade(Math.round(v * 100) / 100)}
            onEnd={() => {
              if (shade !== null) update({ widgetShade: shade });
              setShade(null);
            }}
          />
        )}
      </Card>
      <Card icons>
        <KeptSwitch name="stackRight" title="Right one first" subtitle="A widget stack turns by itself: music while it plays, weather in the morning, your next event" icon="layers" tint={TINTS.violet} />
      </Card>
      <Footer>To move or remove a widget, touch and hold it on the home screen. “Stack” there puts several in one place: swipe up or down to turn them.</Footer>
    </>
  );
}

const local = themed(() => ({
  preview: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', minHeight: 148, paddingHorizontal: space.md, paddingVertical: space.xl, borderRadius: 26, overflow: 'hidden' },
  sample: { flex: 1, alignItems: 'center', gap: 8 },
  tile: { height: ICON_DP.large, justifyContent: 'center' },
  label: { color: '#FFFFFF', fontSize: 13, maxWidth: 80, textAlign: 'center' },
  shape: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: TINTS.grey },
  small: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  // Under the white signs of the places whose app is not known: they are made for the wallpaper, not for a pale page.
  sign: { borderRadius: 18, backgroundColor: TINTS.grey },
  widget: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  widgetBig: { color: '#FFFFFF', fontSize: 34, fontWeight: '300' },
  widgetSmall: { color: 'rgba(255,255,255,0.8)', fontSize: 14 },
}));
