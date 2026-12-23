import { createContext, useContext, type ReactNode } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';

import { LauncherKit, type IconStyle, type InstalledApp } from '../../../modules/launcher-kit';
import { canLockScreen } from '../../doubleTapLock';
import type { useEdgeTrigger } from '../../hooks/useEdgeTrigger';
import type { useOtaUpdates } from '../../hooks/useOtaUpdates';
import { type SchemeChoice } from '../../pixel/scheme';
import type { SetupCheck } from '../../settings/health';
import {
  COLUMN_OPTIONS,
  MAIN_PAGE_OPTIONS,
  ROW_OPTIONS,
  useLauncherSettings,
  type ClockMode,
  type DrawerStyle,
  type HomeLayout,
  type IconSize,
  type IconSpacing,
} from '../../settings/LauncherSettings';
import { useAutoHeight, useWidgetsAlign, type WidgetsAlign } from '../../widgets/widgetLayout';
import { setWidgetLook, useWidgetLook, type WidgetLook } from '../../widgets/widgetLook';
import { RESTRICTED_SETTINGS } from '../SetupCard';
import type { SectionId } from './catalog';
import {
  DeviceOwnerRow,
  GesturesSection,
  LiveAlertsSection,
  MissingFeaturesSection,
  PhoneAccessRow,
  Preview,
  ReportSection,
  RunningSection,
  SetupSection,
  ThemeSection,
  UpdatesSection,
  WallpaperSection,
} from './sections';
import { BLUE, GREEN, ICON_STYLE_TEXT, cap, Divider, PickerRow, Row, Section, Segmented, SwitchRow, styles } from './ui';

type Edge = ReturnType<typeof useEdgeTrigger>;

const WIDGET_LOOKS: Record<WidgetLook, string> = { soft: 'Soft dark', light: 'Light', clear: 'Clear' };
const ALIGN_LABEL: Record<WidgetsAlign, string> = { top: 'Top', middle: 'Middle', bottom: 'Bottom' };
const DRAWER_LABEL: Record<DrawerStyle, string> = { all: 'All apps', groups: 'App Library' };

export const LAYOUT_TEXT: Record<HomeLayout, { label: string; hint: string }> = {
  standard: { label: 'Standard', hint: 'Your apps on swipeable home pages, with widgets to the left.' },
  drawer: { label: 'Drawer', hint: 'Widgets and your dock on a clean home screen. Swipe up for all apps.' },
};

/** Pixel's colours: with the phone's dark theme (Auto), or always light or dark. */
const SCHEMES: SchemeChoice[] = ['auto', 'light', 'dark'];
export const SCHEME_LABEL: Record<SchemeChoice, string> = { auto: 'Auto', light: 'Light', dark: 'Dark' };

/** Told where each section of the open page is, so a search result can scroll to its own. */
export const SectionPlaces = createContext<(id: SectionId, y: number) => void>(() => {});

function Place({ id, children }: { id: SectionId; children: ReactNode }) {
  const report = useContext(SectionPlaces);
  return <View onLayout={(e: LayoutChangeEvent) => report(id, e.nativeEvent.layout.y)}>{children}</View>;
}

/** Colours, wallpaper and theme. */
export function LookPage() {
  const { settings, update } = useLauncherSettings();
  return (
    <>
      <Place id="colours">
        <Section footer="Material You colours from your wallpaper.">
          <PickerRow icon="contrast" color="#5E5CE6" title="Colours">
            <Segmented options={SCHEMES} value={settings.pixelColors} label={(c) => SCHEME_LABEL[c]} onChange={(pixelColors) => update({ pixelColors })} />
          </PickerRow>
        </Section>
      </Place>
      <Place id="wallpaper">
        <WallpaperSection />
      </Place>
      <Place id="theme">
        <ThemeSection />
      </Place>
    </>
  );
}

/** The home screen, its icons, the App Library and the widgets. */
export function HomePage({ apps }: { apps: InstalledApp[] }) {
  const { settings, update } = useLauncherSettings();
  const widgetLook = useWidgetLook();
  const [widgetsAlign, setWidgetsAlign] = useWidgetsAlign();
  const [autoHeight, setAutoHeight] = useAutoHeight();
  return (
    <>
      <Place id="layout">
        <Section title="Home screen" footer={LAYOUT_TEXT[settings.layout].hint}>
          <PickerRow icon="grid" color={BLUE} title="Layout">
            <Segmented<HomeLayout>
              options={['standard', 'drawer']}
              value={settings.layout}
              onChange={(layout) => update({ layout })}
              label={(v) => LAYOUT_TEXT[v].label}
            />
          </PickerRow>
          <Divider />
          <PickerRow icon="apps" color="#FF9F0A" title="Icons per row">
            <Segmented options={COLUMN_OPTIONS} value={settings.columns} onChange={(columns) => update({ columns })} />
          </PickerRow>
          {settings.layout === 'standard' && (
            <>
              <Divider />
              <PickerRow icon="albums" color="#FF375F" title={`Rows per screen · ${settings.columns * settings.rows} apps`}>
                <Segmented options={ROW_OPTIONS} value={settings.rows} onChange={(rows) => update({ rows })} />
              </PickerRow>
              <Divider />
              <PickerRow icon="home" color="#34C759" title="Main home screen">
                <Segmented
                  options={MAIN_PAGE_OPTIONS}
                  value={settings.mainPage}
                  onChange={(mainPage) => update({ mainPage })}
                  label={(v) => (v === 0 ? 'Widgets' : `Page ${v}`)}
                />
              </PickerRow>
            </>
          )}
          <Divider />
          <PickerRow icon="time" color="#30B0C7" title="Clock">
            <Segmented<ClockMode>
              options={['off', 'home', 'everywhere']}
              value={settings.clockMode}
              onChange={(clockMode) => update({ clockMode })}
              label={(v) => ({ off: 'Off', home: 'Home', everywhere: 'Every screen' })[v]}
            />
          </PickerRow>
          <Divider />
          <SwitchRow
            icon="notifications-circle"
            color="#FF3B30"
            title="Unread badges"
            subtitle="How many notifications each app has"
            value={settings.badges}
            onChange={(badges) => update({ badges })}
          />
        </Section>
      </Place>
      <Place id="icons">
        <View style={styles.section}>
          <Preview apps={apps} />
          <Section title="App icons" footer={ICON_STYLE_TEXT[settings.iconStyle].hint}>
            <PickerRow icon="diamond" color="#64D2FF" title="Style">
              <Segmented<IconStyle>
                options={['glass', 'colorful', 'tinted', 'original']}
                value={settings.iconStyle}
                onChange={(iconStyle) => update({ iconStyle })}
                label={(v) => ICON_STYLE_TEXT[v].label}
              />
            </PickerRow>
            <Divider />
            <PickerRow icon="resize" color={GREEN} title="Size">
              <Segmented<IconSize> options={['small', 'medium', 'large']} value={settings.iconSize} onChange={(iconSize) => update({ iconSize })} label={cap} />
            </PickerRow>
            <Divider />
            <PickerRow icon="expand" color="#BF5AF2" title="Spacing">
              <Segmented<IconSpacing>
                options={['compact', 'normal', 'wide']}
                value={settings.iconSpacing}
                onChange={(iconSpacing) => update({ iconSpacing })}
                label={cap}
              />
            </PickerRow>
          </Section>
        </View>
      </Place>
      <Place id="library">
        <Section title="App Library" footer="The two chips at the top of the app screen switch it too.">
          <PickerRow icon="library" color={BLUE} title="App screen opens on">
            <Segmented<DrawerStyle>
              options={['groups', 'all']}
              value={settings.drawerStyle}
              onChange={(drawerStyle) => update({ drawerStyle })}
              label={(v) => DRAWER_LABEL[v]}
            />
          </PickerRow>
        </Section>
      </Place>
      <Place id="widgets">
        <Section title="Widgets" footer="Touch and hold the widgets page to add, move or resize widgets.">
          <PickerRow icon="contrast" color="#FF6B35" title="Widget look">
            <Segmented<WidgetLook> options={['soft', 'light', 'clear']} value={widgetLook} onChange={setWidgetLook} label={(v) => WIDGET_LOOKS[v]} />
          </PickerRow>
          <Divider />
          <PickerRow icon="resize" color="#5E5CE6" title="Place the widgets">
            <Segmented<WidgetsAlign> options={['top', 'middle', 'bottom']} value={widgetsAlign} onChange={setWidgetsAlign} label={(v) => ALIGN_LABEL[v]} />
          </PickerRow>
          <Divider />
          <SwitchRow
            icon="swap-vertical"
            color="#30B0C7"
            title="Auto height"
            subtitle="Each widget only as tall as its content"
            value={autoHeight}
            onChange={setAutoHeight}
          />
        </Section>
      </Place>
    </>
  );
}

/** The theme's own notification centre, control centre and status row, and the taps that lock the phone. */
export function PanelsPage({ edge, on, onChange }: { edge: Edge; on: boolean; onChange: (on: boolean) => void }) {
  const { settings, update } = useLauncherSettings();
  return (
    <>
      <Section
        footer={
          on
            ? undefined
            : edge.topEdge
              ? 'Off, but the swipe from the very top still works. Switch it off below to get Android’s own panels back.'
              : 'Off: Android’s own panels and status bar are in use.'
        }
      >
        <SwitchRow
          icon="toggle"
          color="#30B0C7"
          title="Notification centre, control centre & status bar"
          subtitle="All of them together"
          value={on}
          onChange={onChange}
        />
      </Section>
      {edge.supported && (
        <Place id="open">
          <Section
            title="How they open"
            footer={
              edge.topEdge
                ? 'Swipe down from the top: left half for notifications, right half for controls.'
                : 'Until the swipe from the very top is on, use the small handles under the status bar.'
            }
          >
            <Row
              icon="swap-vertical"
              color={BLUE}
              title="Swipe from the very top"
              subtitle={
                edge.topEdge
                  ? 'In place of Android’s own panel'
                  : edge.topEdgeEnabled
                    ? 'Switched on but not running: turn it off and on again'
                    : 'Tap, then Downloaded apps → Phone Themes top swipe → On'
              }
              right={<Text style={edge.topEdge ? styles.value : styles.valueWarn}>{edge.topEdge ? 'On' : 'Off'}</Text>}
              onPress={edge.openAccessibilitySettings}
              chevron
            />
            {RESTRICTED_SETTINGS && !edge.topEdge && !edge.topEdgeEnabled && (
              <>
                <Divider />
                <Row
                  icon="lock-open"
                  color="#FF9F0A"
                  title="Switch greyed out?"
                  subtitle="Tap, then ⋮ → Allow restricted settings"
                  onPress={edge.openAppSettings}
                  chevron
                />
              </>
            )}
            <Divider />
            <SwitchRow
              icon="options"
              color="#8E8E93"
              title="Open from any app"
              subtitle="Corner swipes over other apps"
              value={edge.enabled}
              onChange={edge.setEnabled}
            />
            {edge.enabled && !edge.permitted && (
              <>
                <Divider />
                <Row
                  icon="layers"
                  color="#FF9F0A"
                  title="Display over other apps"
                  subtitle="Needed for the corner swipes"
                  right={<Text style={styles.valueWarn}>Off</Text>}
                  onPress={edge.requestPermission}
                  chevron
                />
              </>
            )}
            {edge.enabled && edge.permitted && !edge.topEdge && (
              <>
                <Divider />
                <SwitchRow
                  icon="eye"
                  color="#8E8E93"
                  title="Show handles"
                  subtitle={edge.showing ? 'The small bars under the status bar' : `${edge.error ?? 'Your phone stopped them'}: allow Auto-start and battery`}
                  value={settings.edgeHandles}
                  onChange={(edgeHandles) => {
                    update({ edgeHandles });
                    LauncherKit?.setSetting('edgeHandlesVisible', edgeHandles ? '1' : '0');
                    LauncherKit?.syncEdgeTrigger();
                  }}
                />
              </>
            )}
          </Section>
        </Place>
      )}
      <Place id="status">
        <Section title="Status row" footer="It stands in for Android’s status bar. Network speed and app icons are not shown on it.">
          <SwitchRow
            icon="battery-full"
            color="#30D158"
            title="In the two centres"
            subtitle="Clock, signal, Wi-Fi and battery"
            value={settings.panelStatusBar}
            onChange={(panelStatusBar) => update({ panelStatusBar })}
            label="Status row in the notification and control centres"
          />
          <Divider />
          <SwitchRow
            icon="home"
            color={BLUE}
            title="On the home screen"
            subtitle="In place of Android’s bar"
            value={settings.homeStatusBar}
            onChange={(homeStatusBar) => update({ homeStatusBar })}
            label="Status row on the home screen"
          />
          <Divider />
          <SwitchRow
            icon="apps"
            color="#FF9F0A"
            title="In every app"
            subtitle={
              !LauncherKit?.setStatusStrip
                ? 'Needs the newest version of the app'
                : !edge.topEdge
                  ? 'Turn on “Swipe from the very top” above first'
                  : 'A black strip over Android’s bar'
            }
            value={settings.statusEverywhere}
            onChange={(statusEverywhere) => update({ statusEverywhere })}
            label="Status row in every app"
          />
          <Divider />
          <PickerRow icon="contrast" color="#8E8E93" title="Text colour on the home screen">
            <Segmented<'auto' | 'light' | 'dark'>
              options={['auto', 'light', 'dark']}
              value={settings.statusInk}
              onChange={(statusInk) => update({ statusInk })}
              label={(v) => (v === 'auto' ? 'Automatic' : v === 'light' ? 'White' : 'Dark')}
            />
          </PickerRow>
          <Divider />
          <PickerRow icon="battery-half" color="#30D158" title="Battery percentage">
            <Segmented<'inside' | 'outside' | 'off'>
              options={['inside', 'outside', 'off']}
              value={settings.batteryPercent}
              onChange={(batteryPercent) => update({ batteryPercent })}
              label={(v) => (v === 'inside' ? 'Inside' : v === 'outside' ? 'Next to it' : 'Hidden')}
            />
          </PickerRow>
          <Divider />
          <PhoneAccessRow />
          <Divider />
          <DeviceOwnerRow />
        </Section>
      </Place>
      {canLockScreen() && (
        <Place id="gestures">
          <GesturesSection edge={edge} />
        </Place>
      )}
    </>
  );
}

/** What pops up by itself: Live Alerts, the charging animation and the banner. */
export function AlertsPage({ notificationAccess }: { notificationAccess: boolean }) {
  const { settings, update } = useLauncherSettings();
  return (
    <>
      <Place id="live">
        <LiveAlertsSection />
      </Place>
      <Place id="alerts">
        <Section title="Notifications & charging">
          <Row
            icon="notifications"
            color="#FF453A"
            title="Notification access"
            subtitle="Shows notifications and what’s playing"
            right={<Text style={notificationAccess ? styles.value : styles.valueWarn}>{notificationAccess ? 'On' : 'Off'}</Text>}
            onPress={() => LauncherKit?.requestNotificationAccess()}
            chevron
          />
          {LauncherKit?.supportsCustomBanner?.() && (
            <>
              <Divider />
              <SwitchRow
                icon="chatbox-ellipses"
                color="#FF375F"
                title="Frosted notification banner"
                subtitle="Also turn off “Floating notifications” in Android"
                value={settings.customBanner}
                onChange={(customBanner) => update({ customBanner })}
              />
            </>
          )}
          <Divider />
          <SwitchRow
            icon="battery-charging"
            color="#30D158"
            title="Charging animation"
            subtitle="When the charger goes in"
            value={settings.chargeAnimation}
            onChange={(chargeAnimation) => update({ chargeAnimation })}
          />
        </Section>
      </Place>
    </>
  );
}

/** What the phone must allow, and what keeps the launcher running. */
export function PhonePage({ edge, checks, onOpen }: { edge: Edge; checks: SetupCheck[]; onOpen: (id: string) => void }) {
  return (
    <>
      <Place id="setup">
        <SetupSection checks={checks} onOpen={onOpen} />
      </Place>
      <Place id="running">
        <RunningSection edge={edge} />
      </Place>
    </>
  );
}

/** The version, updates, and the problem report. */
export function HelpPage({ updates }: { updates: ReturnType<typeof useOtaUpdates> }) {
  return (
    <>
      <Place id="updates">
        <UpdatesSection updates={updates} />
      </Place>
      <MissingFeaturesSection />
      <Place id="report">
        <ReportSection />
      </Place>
    </>
  );
}
