// One test for each fault the health check of 24 December found and fixed, so that none can come back unnoticed.
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { PermissionsAndroid, Platform, ScrollView } from "react-native";

import { shared as mockFake } from "./helpers";

let mockPicked: string | null = null;
let mockWaiting: object[] = [];
const mockReload = jest.fn(async () => {});
const mockOpen = jest.fn();

jest.mock("../modules/launcher-kit", () => {
  const { shared } = require("./helpers");
  const base: Record<string, unknown> = {
    ...shared.kit,
    getAppIconAsync: async () => "",
    supportsLockScreen: () => true,
    getInstalledAppsAsync: async () => [],
    getPhoneStatus: () => ({ batteryLevel: 50, charging: false }),
    hasNotificationAccess: () => mockWaiting.length > 0,
    getNotificationsVersion: () => 1,
    getNotifications: () => mockWaiting,
    supportsNotificationActions: () => true,
  };
  return {
    LauncherKit: new Proxy(base, {
      get: (t, n: string) => (n in t ? t[n] : () => null),
    }),
  };
});
jest.mock("../src/support/files", () => ({
  saveTextFile: async () => ({ folder: "Documents" }),
  pickTextFile: async () => mockPicked,
  pickFolder: async () => ({
    uri: "content://tree/Documents",
    name: "Documents",
  }),
}));
jest.mock("../src/support/backupFolder", () => ({
  NAME_START: "Phone Themes backup",
  writeBackup: () => undefined,
  listBackups: () => [],
  keepNewest: () => 0,
  readBackup: async () => "",
}));
// Icons are drawn as text in tests; on the phone they never grow with the large-text setting.
jest.mock("@expo/vector-icons/Ionicons", () => () => null);
jest.mock("expo-updates", () => ({ reloadAsync: () => mockReload() }));
jest.mock("expo-intent-launcher", () => ({
  openApplication: (p: string) => mockOpen(p),
}));
jest.mock("react-native-safe-area-context", () => {
  const { View } = require("react-native");
  return {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaInsetsContext: require("react").createContext(null),
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
    SafeAreaView: (p: object) => <View {...p} />,
  };
});

import { ConfirmDialog } from "../src/components/ConfirmDialog";
import { EmergencySettings } from "../src/components/help/emergency";
import { SaveRestore } from "../src/components/help/saveRestore";
import { readChecks } from "../src/components/help/setupCheck";
import { Row } from "../src/components/help/ui";
import { openApp } from "../src/components/InstalledAppIcon";
import { closeConfirm } from "../src/confirm";
import { CARD_TEXT_CAP } from "../src/design/systemFont";
import { loadLock, saveLock } from "../src/lockscreen/config";
import { ListTouch, LockScreen } from "../src/lockscreen/LockScreen";
import { restApp, wakeApp } from "../src/rest";
import { applyTheme, themeBefore } from "../src/settings/themes";
import {
  applyBackup,
  makeBackup,
  partNames,
  readBackup,
} from "../src/support/backup";
import type { PlacedWidget } from "../src/widgets/widgetLayout";

const store = mockFake.store;
const mounted: ReactTestRenderer[] = [];
async function show(node: React.ReactElement) {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(node);
  });
  mounted.push(r);
  return r;
}
const press = async (r: ReactTestRenderer, label: string) => {
  const found = r.root.findAll(
    (n) =>
      typeof n.props?.onPress === "function" &&
      n.props.accessibilityLabel === label,
  );
  await act(async () => found[0].props.onPress());
};
const pressRow = (r: ReactTestRenderer, title: string) =>
  act(async () =>
    r.root
      .findAllByType(Row)
      .find((n) => n.props.title === title)!
      .props.onPress(),
  );
const words = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const pressGo = async (r: ReactTestRenderer, label: RegExp) => {
  const found = r.root.findAll(
    (n) =>
      typeof n.props?.onPress === "function" &&
      label.test(String(n.props.accessibilityLabel ?? "")),
  );
  await act(async () => found[0].props.onPress());
};

const os = Platform.OS;
let granted = false;
let request: jest.SpyInstance;
const CARD = JSON.stringify({
  on: true,
  name: "A",
  blood: "",
  contact: "Asha",
  phone: "12345",
});

beforeEach(() => {
  store.clear();
  mockPicked = null;
  mockWaiting = [];
  mockReload.mockClear();
  mockOpen.mockClear();
  granted = false;
  jest
    .spyOn(PermissionsAndroid, "check")
    .mockImplementation(async () => granted);
  request = jest
    .spyOn(PermissionsAndroid, "request")
    .mockImplementation(async () => {
      granted = true;
      return PermissionsAndroid.RESULTS.GRANTED;
    });
});
afterEach(() => {
  (Platform as { OS: string }).OS = os;
  act(() => {
    closeConfirm();
    mounted.splice(0).forEach((r) => r.unmount());
  });
  jest.restoreAllMocks();
});

test("HC-02: a card that is on without the phone permission says so, and asks for it", async () => {
  (Platform as { OS: string }).OS = "android";
  store.set("emergencyCard", CARD);
  const check = () =>
    readChecks(granted).find((c) => c.title === "Emergency calls")!;
  expect(check().ok).toBe(false);
  const r = await show(<EmergencySettings />);
  expect(words(r)).toContain("Tap to allow phone calls");
  await pressRow(r, "One more step");
  expect(request).toHaveBeenCalled();
  expect(words(r)).not.toContain("Tap to allow phone calls");
  expect(check().ok).toBe(true);
});

test("HC-02: restoring a card that is on asks for the permission before restarting", async () => {
  (Platform as { OS: string }).OS = "android";
  store.set("emergencyCard", CARD);
  mockPicked = JSON.stringify(makeBackup(new Date()));
  store.clear();
  const r = await show(
    <>
      <SaveRestore />
      <ConfirmDialog />
    </>,
  );
  await pressRow(r, "Restore from file…");
  expect(request).not.toHaveBeenCalled();
  await pressGo(r, /^Restore \d+ of \d+$/);
  expect(request).toHaveBeenCalledWith(
    PermissionsAndroid.PERMISSIONS.CALL_PHONE,
  );
  await press(r, "Restart the theme");
  expect(mockReload).toHaveBeenCalled();
});

test("HC-03: the lock screen photo stays chosen after a restore, also from an earlier save", () => {
  saveLock({ ...loadLock(), wallpaper: "photo", photo: "file:///lock.jpg" });
  const file = makeBackup(new Date());
  applyBackup(file);
  expect(loadLock()).toMatchObject({
    wallpaper: "photo",
    photo: "file:///lock.jpg",
  });

  // A file saved before the fix has no background written at all.
  const { wallpaper: _, ...rest } = JSON.parse(file.data.lockStyle);
  applyBackup({
    ...file,
    data: { ...file.data, lockStyle: JSON.stringify(rest) },
  });
  expect(loadLock().wallpaper).toBe("photo");

  // A phone without that photo gets the usual background, not an empty one.
  store.clear();
  applyBackup(file);
  expect(loadLock()).toMatchObject({ wallpaper: "glass-burgundy", photo: "" });
});

test("HC-04: widgets of other apps move to home screens of their own", () => {
  const full: PlacedWidget[] = [
    { id: "w1", type: "weather", size: "small" },
    { id: "w2", type: "notes", size: "medium" },
    { id: "w3", type: "calendar", size: "small", page: 1 },
  ];
  store.set("homeWidgets", JSON.stringify(full));
  const file = makeBackup(new Date());
  store.set(
    "homeWidgets",
    JSON.stringify([
      { id: "a1", type: "android", size: "large", hostId: 3 },
      { id: "a2", type: "android", size: "large", hostId: 4, page: 2 },
    ]),
  );
  applyBackup(file);
  const after = () =>
    (JSON.parse(store.get("homeWidgets")!) as PlacedWidget[]).map(
      (w) => `${w.id}:${w.page ?? 0}`,
    );
  expect(after()).toEqual(["w1:0", "w2:0", "w3:1", "a1:2", "a2:3"]);
  // Restoring the same file again changes nothing.
  applyBackup(file);
  expect(after()).toEqual(["w1:0", "w2:0", "w3:1", "a1:2", "a2:3"]);
});

test('HC-06: no "Undo theme" is left over from before a restore', () => {
  const file = makeBackup(new Date());
  applyTheme("forest", { theme: "original", iconShape: "system" }, () => {});
  expect(themeBefore()).not.toBeNull();
  applyBackup(file);
  expect(themeBefore()).toBeNull();
});

test("HC-07: a damaged part is left out, named, and left alone by a restore", async () => {
  store.set(
    "homeWidgets",
    JSON.stringify([{ id: "n1", type: "notes", size: "medium" }]),
  );
  store.set("note:n1", "{broken");
  store.set("weightLog", "{broken");
  store.set("worldCities", '["Asia/Kolkata"]');
  const file = makeBackup(new Date());
  expect(readBackup(JSON.stringify(file))).not.toBeNull();
  expect(file.left).toEqual(["weightLog", "note:n1"]);
  expect(partNames(file.left!)).toBe("weight log, a note");

  store.set("weightLog", '[{"day":"2026-12-01","kg":70}]');
  store.set("note:n1", '"new words"');
  applyBackup(file);
  expect(store.get("weightLog")).toContain("70");
  expect(store.get("note:n1")).toBe('"new words"');

  store.set("weightLog", "{broken");
  const r = await show(<SaveRestore />);
  await pressRow(r, "Back up now");
  expect(words(r)).toContain("Left out, as it is damaged: weight log");
});

test("HC-08: Cancel on a resting app leaves the screen it was tapped in", async () => {
  const r = await show(<ConfirmDialog />);
  const onOpened = jest.fn();
  restApp("com.chat", "Chat", Date.now() + 3600_000);
  await act(async () => openApp("com.chat", { onOpened }));
  await press(r, "Cancel");
  expect(onOpened).not.toHaveBeenCalled();
  await act(async () => openApp("com.chat", { onOpened }));
  await press(r, "Open anyway");
  expect(onOpened).toHaveBeenCalledTimes(1);
  wakeApp("com.chat");
});

test("HC-09: the editor’s preview keeps to the same large-text limit as the lock screen", async () => {
  const r = await show(
    <LockScreen config={{ ...loadLock(), widgets: ["battery"] }} preview />,
  );
  // The words as Android gets them. Plain values only: a failure that prints screen nodes never finishes.
  const caps = r.root
    .findAll((n) => (n.type as unknown) === "Text")
    .map((n) => n.props.maxFontSizeMultiplier ?? "no limit");
  expect(caps.length).toBeGreaterThan(0);
  expect([...new Set(caps)]).toEqual([CARD_TEXT_CAP]);
});

test("lock screen card: off unless added, and names stay hidden until chosen", async () => {
  store.set(
    "homeWidgets",
    JSON.stringify([{ id: "n1", type: "notes", size: "medium" }]),
  );
  store.set(
    "note:n1",
    JSON.stringify("Shopping\n[x] bread\n[ ] Buy milk\n[ ] Pay the bill"),
  );
  // Saved by the version where the card was there to begin with.
  store.set(
    "lockStyle",
    JSON.stringify({
      version: 3,
      widgets: ["event", "weather", "note", "buds"],
      widgetsLow: true,
      wallpaper: "same",
    }),
  );
  expect(loadLock()).toMatchObject({
    version: 8,
    widgets: [],
    names: false,
    wallpaper: "same",
  });
  expect(loadLock()).not.toHaveProperty("widgetsLow");
  const bare = words(await show(<LockScreen config={loadLock()} />));
  expect(bare).not.toContain("Nothing in your note");
  expect(bare).not.toContain("Buds not connected");
  // Added by choice, a row stays.
  saveLock({ ...loadLock(), widgets: ["note"] });
  expect(loadLock().widgets).toEqual(["note"]);

  const hidden = words(await show(<LockScreen config={loadLock()} />));
  expect(hidden).toContain("2 items · unlock to read");
  expect(hidden).not.toContain("Buy milk");
  const shown = words(
    await show(<LockScreen config={{ ...loadLock(), names: true }} />),
  );
  expect(shown).toContain("Buy milk");
  expect(shown).toContain("1 more in your note");
  expect(shown).not.toContain("bread");
});

test("lock screen: every app gets a card, and a long list scrolls without unlocking", async () => {
  mockWaiting = ["one", "two", "three", "four", "five", "six"].map(
    (app, i) => ({
      key: app,
      packageName: `com.${app}`,
      appName: app,
      title: app,
      text: "",
      postTime: 1000 + i,
      clearable: true,
    }),
  );
  const r = await show(<LockScreen config={loadLock()} />);
  for (const app of ["one", "six"]) expect(words(r)).toContain(app);
  expect(words(r)).not.toContain("more app");
  const list = () => r.root.findByType(ScrollView);
  // All of it fits: a swipe up on the cards still unlocks.
  await act(async () => {
    list().props.onLayout({ nativeEvent: { layout: { height: 300 } } });
    list().props.onContentSizeChange(0, 200);
  });
  expect(list().props.scrollEnabled).toBe(false);
  await act(async () => list().props.onContentSizeChange(0, 500));
  expect(list().props.scrollEnabled).toBe(true);

  // A card the bottom edge would cut in half is not drawn until it is scrolled to.
  const slots = () =>
    list().findAll(
      (n) =>
        typeof n.type === "string" &&
        typeof n.props.onLayout === "function" &&
        n.props.accessibilityRole !== "button" &&
        n.props.style?.opacity !== undefined,
    );
  const place = (i: number, y: number) =>
    slots()[i].props.onLayout({ nativeEvent: { layout: { y, height: 80 } } });
  await act(async () => slots().forEach((_, i) => place(i, i * 88)));
  expect(slots().map((n) => n.props.style.opacity)).toEqual([1, 1, 1, 0, 0, 0]);
  expect(slots().map((n) => n.props.pointerEvents)).toEqual([
    "auto",
    "auto",
    "auto",
    "none",
    "none",
    "none",
  ]);
  await act(async () =>
    list().props.onScroll({ nativeEvent: { contentOffset: { y: 88 } } }),
  );
  expect(slots().map((n) => n.props.style.opacity)).toEqual([0, 1, 1, 1, 0, 0]);
  // At rest at its end it lets the swipe up through too; a card is brought back by a swipe down.
  await act(async () =>
    list().props.onScroll({ nativeEvent: { contentOffset: { y: 200 } } }),
  );
  await act(async () => new Promise((r) => setTimeout(r, 200)));
  expect(list().props.scrollEnabled).toBe(false);
  await act(async () =>
    list().props.onScroll({ nativeEvent: { contentOffset: { y: 88 } } }),
  );
  await act(async () => new Promise((r) => setTimeout(r, 10)));
  expect(list().props.scrollEnabled).toBe(true);

  const finger = new ListTouch();
  finger.setInside(true);
  expect(finger.holds()).toBe(false);
  finger.setScrolls(true);
  expect(finger.holds()).toBe(true);
  finger.setInside(false);
  expect(finger.holds()).toBe(false);
});
