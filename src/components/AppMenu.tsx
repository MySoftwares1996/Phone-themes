import Ionicons from '@expo/vector-icons/Ionicons';
import { SOFT_SCROLL } from '../design/softScroll';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { PopIn } from '../design/PopIn';
import { useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, ScrollView, StyleSheet, View } from 'react-native';

import { LauncherKit, type InstalledApp, type WidgetProvider } from '../../modules/launcher-kit';
import { ProviderCard } from '../widgets/AppWidgetPicker';
import { canHostWidgets } from '../widgets/HostedWidget';
import { GROUP_NAMES, groupName, SHOWN_AS } from '../appGroups';
import {
  addGroup,
  closeAppMenu,
  closeRename,
  groupCalled,
  groupTitle,
  moveApp,
  removeGroup,
  renameGroup,
  useAppMenu,
  useGroupConfig,
  useGroupMoves,
  useRenaming,
} from '../appMenu';
import { ui } from '../design/controls';
import { Text, TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { launchIntent } from '../launch';
import { WIDGET_STYLES } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { restApp, restChoices, restOf, untilWords, wakeApp } from '../rest';
import { ink, useLightScheme } from '../pixel/md';
import { noted } from '../support/errorLog';
import { openApp } from './InstalledAppIcon';
import { requestWidgets, type WidgetSize } from '../widgets/widgetLayout';
import { Segmented } from './Segmented';

type IconName = ComponentProps<typeof Ionicons>['name'];

function Row({ icon, label, detail, onPress }: { icon: IconName; label: string; detail?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [ui.row, styles.row, pressed && ui.pressed]}>
      <View style={styles.flex}>
        <Text style={ui.item}>{label}</Text>
        {detail ? <Text style={ui.body}>{detail}</Text> : null}
      </View>
      <Ionicons name={icon} size={20} color={ink.muted} />
    </Pressable>
  );
}

const STYLE_NAMES = { glass: 'Glass', solid: 'Solid', clear: 'Clear' } as const;

/** The widgets this app offers; none without the Android code, or if Android will not say. */
function widgetsOf(packageName: string): WidgetProvider[] {
  if (!canHostWidgets()) return [];
  try {
    return LauncherKit?.getWidgetProviders().filter((p) => p.packageName === packageName) ?? [];
  } catch {
    return [];
  }
}

/** Names no group may take: the boxes that fill themselves. */
const TAKEN = ['suggestions', 'recently added'];

/** A name to type, and a button that takes it. */
function NameField({ initial, action, allowed, onSave }: { initial: string; action: string; allowed: (name: string) => boolean; onSave: (name: string) => void }) {
  const [name, setName] = useState(initial);
  const ok = !!name.trim() && !TAKEN.includes(name.trim().toLowerCase()) && allowed(name.trim());
  return (
    <View style={styles.field}>
      <TextInput accessibilityLabel="Group name" value={name} onChangeText={setName} autoFocus maxLength={24} placeholder="Group name" placeholderTextColor={ink.muted} style={ui.field} />
      <Pressable accessibilityRole="button" accessibilityLabel={action} disabled={!ok} onPress={() => onSave(name.trim())} style={[ui.button, !ok && ui.quietButton]}>
        <Text style={[ui.buttonText, !ok && { color: ink.muted }]}>{action}</Text>
      </Pressable>
    </View>
  );
}

function Dialog({ title, onClose, onBack, children }: { title: string; onClose: () => void; onBack?: () => void; children: ReactNode }) {
  useLightScheme(); // redraw when the light or dark scheme changes
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onBack ?? onClose}>
      <Pressable style={[StyleSheet.absoluteFill, ui.scrim]} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior="padding" style={styles.wrap} pointerEvents="box-none">
        <PopIn style={[ui.dialog, styles.menu]}>
          <Text numberOfLines={1} style={[ui.title, styles.title]}>
            {title}
          </Text>
          {children}
        </PopIn>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Rename({ id }: { id: string }) {
  const config = useGroupConfig();
  return (
    <Dialog title={`Rename ${groupTitle(id, config)}`} onClose={closeRename}>
      <NameField
        initial={groupTitle(id, config)}
        action="Save"
        allowed={(name) => [undefined, id].includes(groupCalled(name, GROUP_NAMES))}
        onSave={(name) => {
          renameGroup(id, name);
          closeRename();
        }}
      />
      {config.custom.includes(id) && (
        <Row
          icon="remove-circle-outline"
          label="Remove group"
          detail="Its apps go back to their own groups"
          onPress={() => {
            closeRename();
            removeGroup(id);
          }}
        />
      )}
    </Dialog>
  );
}

function Menu({ app, pinnedIn, onDone }: { app: InstalledApp; pinnedIn?: string; onDone: () => void }) {
  const moves = useGroupMoves();
  const config = useGroupConfig();
  const { settings, update } = useLauncherSettings();
  const [view, setView] = useState<'actions' | 'groups' | 'new' | 'rest' | 'widgets'>('actions');
  const widgets = useMemo(() => widgetsOf(app.packageName), [app.packageName]);
  // Where Back goes from the name box: the menu it was opened from.
  const [newFrom, setNewFrom] = useState<'actions' | 'groups'>('actions');
  const startNew = (from: 'actions' | 'groups') => {
    setNewFrom(from);
    setView('new');
  };
  const resting = restOf(app.packageName);
  const automatic = groupName(app);
  const kept = moves[app.packageName];
  const current = !kept ? automatic : config.custom.includes(kept) ? kept : (SHOWN_AS[kept] ?? kept);
  // A cloned or work app: the phone's page would be the original app's, so it is not offered here.
  const own = !app.packageName.includes('@');
  const appInfo = () => {
    onDone();
    launchIntent('android.settings.APPLICATION_DETAILS_SETTINGS', { data: `package:${app.packageName}` }).catch(noted('AppMenu'));
  };
  // Android's own "Do you want to uninstall this app?" box (it never removes anything by itself).
  const uninstall = () => {
    onDone();
    launchIntent('android.intent.action.DELETE', { data: `package:${app.packageName}` }).catch(noted('AppMenu'));
  };
  const moveTo = (id: string) => {
    // Its own group again: nothing to remember.
    moveApp(app.packageName, id === automatic ? null : id);
    onDone();
  };
  const addWidget = async (p: WidgetProvider, size: WidgetSize) => {
    onDone();
    try {
      // Android asks once to allow the app's widgets; -1 when the person says no.
      const hostId = (await LauncherKit?.addHostedWidgetAsync(p.provider)) ?? -1;
      if (hostId >= 0) requestWidgets({ kind: 'hosted', hostId, provider: p.provider, label: p.label, size });
    } catch (e) {
      noted('AppMenu')(e);
    }
  };
  return (
    <Dialog
      title={view === 'widgets' ? `${app.label} widgets` : view === 'actions' ? app.label : view === 'rest' ? `Rest ${app.label}` : view === 'new' ? `New group for ${app.label}` : `Move ${app.label} to`}
      onClose={onDone}
      onBack={view === 'actions' ? undefined : () => setView(view === 'new' ? newFrom : 'actions')}
    >
      {view === 'new' ? (
        <NameField initial="" action="Create and move" allowed={() => true} onSave={(name) => moveTo(addGroup(name, GROUP_NAMES))} />
      ) : view === 'rest' ? (
        restChoices(new Date()).map((c) => (
          <Row
            key={c.label}
            icon="moon-outline"
            label={c.label}
            onPress={() => {
              restApp(app.packageName, app.label, c.until);
              onDone();
            }}
          />
        ))
      ) : view === 'widgets' ? (
        <ScrollView {...SOFT_SCROLL} style={styles.list}>
          <View style={styles.field}>
            <Text style={ui.item}>Widget background</Text>
            <Segmented<(typeof WIDGET_STYLES)[number]> options={[...WIDGET_STYLES]} value={settings.widgetStyle} label={(v) => STYLE_NAMES[v]} onChange={(widgetStyle) => update({ widgetStyle })} />
            <Text style={ui.body}>For all widgets on your home screen.</Text>
          </View>
          {widgets.map((p) => (
            <ProviderCard key={p.provider} p={p} fits={() => true} onAdd={addWidget} inMenu />
          ))}
        </ScrollView>
      ) : view === 'groups' ? (
        <ScrollView {...SOFT_SCROLL} style={styles.list}>
          <Row icon="add-circle-outline" label="New group" onPress={() => startNew('groups')} />
          {[...GROUP_NAMES, ...config.custom].map((id) => (
            <Row key={id} icon={id === current ? 'checkmark-circle' : 'ellipse-outline'} label={groupTitle(id, config)} onPress={() => moveTo(id)} />
          ))}
        </ScrollView>
      ) : (
        <ScrollView {...SOFT_SCROLL} style={styles.list}>
          <Row
            icon="open-outline"
            label="Open"
            onPress={() => {
              onDone();
              openApp(app.packageName);
            }}
          />
          {pinnedIn ? (
            <>
              <Row
                icon="remove-circle-outline"
                label="Remove from home screen"
                onPress={() => {
                  onDone();
                  requestWidgets({ kind: 'unpin', id: pinnedIn, packageName: app.packageName });
                }}
              />
              <Row
                icon="move-outline"
                label="Move icons"
                onPress={() => {
                  onDone();
                  requestWidgets({ kind: 'edit' });
                }}
              />
            </>
          ) : (
            <Row
              icon="home-outline"
              label="Add to home screen"
              onPress={() => {
                onDone();
                requestWidgets({ kind: 'pin', packageName: app.packageName });
              }}
            />
          )}
          {widgets.length > 0 && (
            <Row icon="apps-outline" label="Widgets" detail={`${widgets.length} to add to your home screen`} onPress={() => setView('widgets')} />
          )}
          {resting ? (
            <Row
              icon="sunny-outline"
              label="Stop resting"
              detail={`Resting until ${untilWords(resting.until, new Date())}`}
              onPress={() => {
                wakeApp(app.packageName);
                onDone();
              }}
            />
          ) : (
            <Row icon="moon-outline" label="Rest this app" detail="Ask before opening it, for a while" onPress={() => setView('rest')} />
          )}
          <Row icon="folder-outline" label="Move to group" detail={`Now in ${groupTitle(current, config)}`} onPress={() => setView('groups')} />
          <Row icon="add-circle-outline" label="Create new group" detail="And move this app into it" onPress={() => startNew('actions')} />
          <Row
            icon="eye-off-outline"
            label="Hide app"
            detail="Bring it back in Settings → Home screen → Hide apps"
            onPress={() => {
              onDone();
              update({ hidden: [...settings.hidden.filter((p) => p !== app.packageName), app.packageName] });
            }}
          />
          {own && <Row icon="information-circle-outline" label="App info" onPress={appInfo} />}
          {own && <Row icon="trash-outline" label="Uninstall" onPress={uninstall} />}
        </ScrollView>
      )}
    </Dialog>
  );
}

/** What holding an app shows. Drawn once, over everything else. */
export function AppMenu() {
  const menu = useAppMenu();
  const renaming = useRenaming();
  if (renaming) return <Rename key={renaming} id={renaming} />;
  return menu ? <Menu key={menu.app.packageName} app={menu.app} pinnedIn={menu.pinnedIn} onDone={closeAppMenu} /> : null;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', paddingHorizontal: space.xxl, paddingVertical: space.xxl },
  menu: { paddingBottom: space.sm, maxHeight: '85%' },
  title: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.sm },
  list: { flexShrink: 1 },
  row: { paddingVertical: space.sm },
  field: { gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm },
  flex: { flex: 1 },
});
