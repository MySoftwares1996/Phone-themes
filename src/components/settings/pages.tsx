import { createContext, useContext, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { type IconStyle, type InstalledApp } from '../../../modules/launcher-kit';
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
import type { SectionId } from './catalog';
import {
  DeviceOwnerSection,
  GesturesSection,
  MissingFeaturesSection,
  Preview,
  ReportSection,
  RunningSection,
  SetupSection,
  ThemeSection,
  UpdatesSection,
  WallpaperSection,
} from './sections';
import { BLUE, GREEN, ICON_STYLE_TEXT, cap, Divider, PickerRow, Section, Segmented, SwitchRow, styles } from './ui';

const WIDGET_LOOKS: Record<WidgetLook, string> = { soft: 'Soft dark', light: 'Light', clear: 'Clear' };
const ALIGN_LABEL: Record<WidgetsAlign, string> = { top: 'Top', middle: 'Middle', bottom: 'Bottom' };
const DRAWER_LABEL: Record<DrawerStyle, string> = { all: 'All apps', groups: 'App Library' };

const LAYOUT_TEXT: Record<HomeLayout, { label: string; hint: string }> = {
  standard: { label: 'Standard', hint: 'Your apps on swipeable home pages, with widgets to the left.' },
  drawer: { label: 'Drawer', hint: 'Widgets and your dock on a clean home screen. Swipe up for all apps.' },
};

/** Pixel's colours: with the phone's dark theme (Auto), or always light or dark. */
const SCHEMES: SchemeChoice[] = ['auto', 'light', 'dark'];
const SCHEME_LABEL: Record<SchemeChoice, string> = { auto: 'Auto', light: 'Light', dark: 'Dark' };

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
export function HomePage({ apps, canLock }: { apps: InstalledApp[]; canLock: boolean }) {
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
      <Place id="gestures">
        <GesturesSection canLock={canLock} />
      </Place>
    </>
  );
}

/** What the phone must allow, and what keeps the launcher running. */
export function PhonePage({ checks, onOpen }: { checks: SetupCheck[]; onOpen: (id: SetupCheck['id']) => void }) {
  return (
    <>
      <Place id="setup">
        <SetupSection checks={checks} onOpen={onOpen} />
      </Place>
      <Place id="running">
        <RunningSection />
      </Place>
      <DeviceOwnerSection />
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
