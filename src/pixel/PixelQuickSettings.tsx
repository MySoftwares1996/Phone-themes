import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Animated,
  Image,
  LayoutAnimation,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderHandlers,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LauncherKit } from "../../modules/launcher-kit";
import { useQuickControls } from "../components/ControlCenter";
import { PanelStatusBar } from "../components/PanelStatusBar";
import { haptic } from "../haptics";
import { backdropOpacity, type SheetController } from "../hooks/useHomeSheets";
import { useMinute } from "../hooks/useMinute";
import { claimTouch, usePanelSwitch } from "../hooks/usePanelSwitch";
import { useLauncherSettings } from "../settings/LauncherSettings";
import { useNowPlaying } from "../widgets/useWidgetData";
import { md } from "./md";
import {
  BrightnessBar,
  loadPixelTiles,
  PillTile,
  PIXEL_TILES_KEY,
  useQuickTiles,
  type QuickTile,
} from "./QuickTiles";

const TILE_H = 72;
const GAP = 10;
/** The media card with its margin, and the page dots with theirs. */
const MEDIA_H = 86 + 14;
const DOTS_H = 6 + 12;

/**
 * Pixel's Quick Settings, pulled down from the top (the second pull, or the right half): the brightness bar,
 * two columns of large tiles in pages, what is playing, and Edit and Settings. Every switch flips right here.
 */
export function PixelQuickSettings({
  controller,
  open,
  onClose,
  onSwitch,
  blurTarget,
}: {
  controller: SheetController;
  open: boolean;
  onClose: () => void;
  onSwitch?: () => void;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { settings } = useLauncherSettings();
  const controls = useQuickControls(open, onClose);
  const { status, tip, panel } = controls;
  const all = useQuickTiles(controls, onClose);
  const music = useNowPlaying(open);
  const panelSwitch = usePanelSwitch("right", onSwitch);
  const [order, setOrder] = useState<string[]>(loadPixelTiles);
  const [editing, setEditing] = useState(false);
  const [page, setPage] = useState(0);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  /** The height left for the tiles, the dots and the media card (measured once laid out). */
  const [roomH, setRoomH] = useState(0);
  const ownStatusBar = settings.panelStatusBar && (open || !blurTarget);

  useEffect(() => {
    if (open) return;
    const t = setTimeout(() => {
      setEditing(false);
      setPage(0);
      scrollRef.current?.scrollTo({ x: 0, animated: false });
    }, 300);
    return () => clearTimeout(t);
  }, [open]);

  const save = (next: string[]) => {
    LayoutAnimation.configureNext(
      LayoutAnimation.create(200, "easeInEaseOut", "opacity"),
    );
    setOrder(next);
    LauncherKit?.setSetting(PIXEL_TILES_KEY, JSON.stringify(next));
  };

  const pad = 16;
  const gridW = width - pad * 2;
  const tileW = (gridW - GAP) / 2;
  const shown = order
    .map((id) => all.find((t) => t.id === id))
    .filter((t): t is QuickTile => !!t);
  const hidden = all.filter((t) => !order.includes(t.id));

  // Only a session with something to show (Android keeps empty, stopped ones around).
  const playing =
    music.playing && (music.playing.title || music.playing.playing)
      ? music.playing
      : null;
  // As many rows as fit in the room left once the dots and the media card have theirs (at least 2, at most 6);
  // the rest go on further pages. Worked out on every draw, so the card coming or going never cuts a row off.
  const room = (roomH || height * 0.5) - (playing ? MEDIA_H : 0) - DOTS_H;
  const rows = Math.max(
    2,
    Math.min(6, Math.floor((room + GAP) / (TILE_H + GAP))),
  );
  const perPage = rows * 2;
  const items: { key: string; node: ReactNode }[] = shown.map((t) => ({
    key: t.id,
    node: editing ? (
      <View key={t.id}>
        <View pointerEvents="none">
          <PillTile tile={t} width={tileW} height={TILE_H} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${t.label}`}
          hitSlop={8}
          onPress={() => save(order.filter((x) => x !== t.id))}
          style={[
            styles.badge,
            {
              backgroundColor: md.surfaceContainerHigh,
              borderColor: md.outline,
            },
          ]}
        >
          <MaterialIcons name="remove" size={16} color={md.onSurface} />
        </Pressable>
      </View>
    ) : (
      <PillTile key={t.id} tile={t} width={tileW} height={TILE_H} />
    ),
  }));
  if (editing) {
    for (const t of hidden) {
      items.push({
        key: `add-${t.id}`,
        node: (
          <Pressable
            key={`add-${t.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Add ${t.label}`}
            onPress={() => save([...order, t.id])}
            style={({ pressed }) => [
              styles.addTile,
              { width: tileW, height: TILE_H, borderColor: md.outline },
              pressed && { opacity: 0.7 },
            ]}
          >
            <MaterialIcons
              name={t.icon}
              size={22}
              color={md.onSurfaceVariant}
            />
            <Text
              numberOfLines={1}
              style={[styles.addLabel, { color: md.onSurfaceVariant }]}
            >
              {t.label}
            </Text>
            <MaterialIcons name="add" size={18} color={md.primary} />
          </Pressable>
        ),
      });
    }
  }
  const pages: { key: string; items: typeof items }[] = [];
  for (let i = 0; i < items.length; i += perPage)
    pages.push({ key: `p${i}`, items: items.slice(i, i + perPage) });
  if (pages.length === 0) pages.push({ key: "p0", items: [] });

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setPage(Math.round(e.nativeEvent.contentOffset.x / gridW));

  // Pages turn by our own sideways drag: started on a tile, Android's paging scroll never got the gesture
  // (the tile kept it), so the swipe did nothing. A swipe right on the first page is left alone: that one
  // switches to the notification shade.
  const [pager] = useState(() => new TilePager(scrollRef, setPage));
  useEffect(() => pager.update(page, pages.length, gridW));
  const progress = controller.translateY.interpolate({
    inputRange: [-height, 0],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  const now = useMinute(open);
  const clock = now
    .toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    .replace(/\s?[AaPp]\.?\s?[Mm]\.?$/, "");
  const date = now.toLocaleDateString([], {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={open ? "auto" : "none"}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? "auto" : "no-hide-descendants"}
      {...panelSwitch}
      {...controller.sheetHandlers}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { opacity: backdropOpacity(controller, height) },
        ]}
      >
        <View
          style={[StyleSheet.absoluteFill, { backgroundColor: md.surface }]}
        />
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Close quick settings"
        />
      </Animated.View>
      <PanelStatusBar show={!!blurTarget && ownStatusBar} surface />
      <Animated.View
        pointerEvents="box-none"
        style={[
          styles.content,
          {
            paddingTop: insets.top + 12,
            paddingBottom: insets.bottom + 12,
            paddingHorizontal: pad,
          },
          {
            opacity: progress.interpolate({
              inputRange: [0, 0.15],
              outputRange: [0, 1],
              extrapolate: "clamp",
            }),
          },
          {
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-40, 0],
                  extrapolate: "clamp",
                }),
              },
            ],
          },
        ]}
      >
        {!status ? (
          LauncherKit ? null : (
            <Text style={[styles.note, { color: md.onSurfaceVariant }]}>
              Quick Settings work in the Android app.
            </Text>
          )
        ) : (
          <>
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.clock, { color: md.onSurface }]}>
                  {clock}
                </Text>
                <Text style={[styles.date, { color: md.onSurfaceVariant }]}>
                  {date}
                </Text>
              </View>
              {status.batteryLevel != null && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Battery"
                  onPress={() => panel("battery")}
                  style={[
                    styles.chip,
                    { backgroundColor: md.surfaceContainerHigh },
                  ]}
                >
                  <MaterialIcons
                    name={
                      status.charging ? "battery-charging-full" : "battery-std"
                    }
                    size={18}
                    color={md.onSurface}
                  />
                  <Text style={[styles.chipText, { color: md.onSurface }]}>
                    {status.batteryLevel}%
                  </Text>
                </Pressable>
              )}
            </View>
            {tip ? (
              <View
                style={[styles.tip, { backgroundColor: md.secondaryContainer }]}
              >
                <Text
                  style={[styles.tipText, { color: md.onSecondaryContainer }]}
                  numberOfLines={2}
                >
                  {tip}
                </Text>
              </View>
            ) : null}
            <View style={{ marginTop: 14 }}>
              <BrightnessBar controls={controls} />
            </View>
            <View
              style={{ flex: 1, marginTop: 14 }}
              onLayout={(e) =>
                setRoomH(Math.round(e.nativeEvent.layout.height))
              }
            >
              <View {...pager.handlers}>
                <ScrollView
                  ref={scrollRef}
                  horizontal
                  pagingEnabled
                  scrollEnabled={false}
                  showsHorizontalScrollIndicator={false}
                  onScroll={onScroll}
                  scrollEventThrottle={32}
                  style={{ width: gridW, flexGrow: 0 }}
                >
                  {pages.map((p) => (
                    <View key={p.key} style={[styles.page, { width: gridW }]}>
                      {p.items.map((it) => it.node)}
                    </View>
                  ))}
                </ScrollView>
              </View>
              {pages.length > 1 && (
                <View
                  style={styles.dots}
                  accessible
                  accessibilityLabel={`Page ${page + 1} of ${pages.length}`}
                >
                  {pages.map((p, i) => (
                    <View
                      key={p.key}
                      style={[
                        styles.dot,
                        {
                          backgroundColor: i === page ? md.primary : md.outline,
                        },
                        i === page && styles.dotOn,
                      ]}
                    />
                  ))}
                </View>
              )}
              {playing && (
                <View
                  style={[
                    styles.media,
                    { backgroundColor: md.surfaceContainerHigh },
                  ]}
                >
                  {playing.art ? (
                    <Image source={{ uri: playing.art }} style={styles.art} />
                  ) : (
                    <View
                      style={[
                        styles.art,
                        styles.center,
                        { backgroundColor: md.secondaryContainer },
                      ]}
                    >
                      <MaterialIcons
                        name="music-note"
                        size={26}
                        color={md.onSecondaryContainer}
                      />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text
                      numberOfLines={1}
                      style={[styles.mediaTitle, { color: md.onSurface }]}
                    >
                      {playing.title || "Playing"}
                    </Text>
                    {!!playing.artist && (
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.mediaSub,
                          { color: md.onSurfaceVariant },
                        ]}
                      >
                        {playing.artist}
                      </Text>
                    )}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Previous"
                    hitSlop={8}
                    onPress={() => music.control("previous")}
                  >
                    <MaterialIcons
                      name="skip-previous"
                      size={28}
                      color={md.onSurface}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={playing.playing ? "Pause" : "Play"}
                    onPress={() => {
                      haptic("light");
                      music.control(playing.playing ? "pause" : "play");
                    }}
                    style={[styles.play, { backgroundColor: md.primary }]}
                  >
                    <MaterialIcons
                      name={playing.playing ? "pause" : "play-arrow"}
                      size={26}
                      color={md.onPrimary}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Next"
                    hitSlop={8}
                    onPress={() => music.control("next")}
                  >
                    <MaterialIcons
                      name="skip-next"
                      size={28}
                      color={md.onSurface}
                    />
                  </Pressable>
                </View>
              )}
            </View>
            <View style={styles.footer}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  editing ? "Done editing tiles" : "Edit tiles"
                }
                onPress={() => setEditing((e) => !e)}
                style={({ pressed }) => [
                  styles.footerBtn,
                  {
                    backgroundColor: editing
                      ? md.primary
                      : md.surfaceContainerHigh,
                  },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <MaterialIcons
                  name={editing ? "check" : "edit"}
                  size={20}
                  color={editing ? md.onPrimary : md.onSurface}
                />
                {editing && (
                  <Text style={[styles.footerText, { color: md.onPrimary }]}>
                    Done
                  </Text>
                )}
              </Pressable>
              <View style={[styles.handle, { backgroundColor: md.outline }]} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Settings"
                onPress={() => panel("settings")}
                style={({ pressed }) => [
                  styles.footerBtn,
                  { backgroundColor: md.surfaceContainerHigh },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <MaterialIcons name="settings" size={20} color={md.onSurface} />
              </Pressable>
            </View>
            {!status.canWriteSettings && (
              <Pressable
                accessibilityRole="button"
                onPress={() => LauncherKit?.setBrightness(status.brightness)}
              >
                <Text style={[styles.note, { color: md.onSurfaceVariant }]}>
                  Allow “Modify system settings” to use brightness and
                  auto-rotate. Tap here.
                </Text>
              </Pressable>
            )}
          </>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    marginTop: 18,
  },
  clock: { fontSize: 40, fontWeight: "400" },
  date: { fontSize: 15, marginTop: 2 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
  },
  chipText: { fontSize: 14, fontWeight: "500" },
  tip: {
    marginTop: 10,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  tipText: { fontSize: 13 },
  page: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GAP,
    alignContent: "flex-start",
  },
  badge: {
    position: "absolute",
    top: -6,
    left: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  addTile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 1,
    borderStyle: "dashed",
  },
  addLabel: { flex: 1, fontSize: 14 },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    marginTop: 12,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotOn: { width: 16 },
  media: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 14,
    borderRadius: 28,
    padding: 12,
    height: 86,
  },
  art: { width: 60, height: 60, borderRadius: 14 },
  mediaTitle: { fontSize: 15, fontWeight: "500" },
  mediaSub: { fontSize: 13, marginTop: 2 },
  play: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
  },
  footerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: 22,
    justifyContent: "center",
  },
  footerText: { fontSize: 14, fontWeight: "500" },
  handle: { width: 32, height: 4, borderRadius: 2, opacity: 0.6 },
  note: { fontSize: 12, textAlign: "center", marginTop: 8 },
});

/**
 * Turns the tile pages by its own sideways drag. Started on a tile, Android's paging scroll never got the
 * gesture (the tile kept it), so the swipe did nothing. A swipe right on the first page is left alone:
 * that one switches to the notification shade.
 */
class TilePager {
  private page = 0;
  private count = 1;
  private w = 1;
  readonly handlers: GestureResponderHandlers;

  constructor(
    private readonly scroll: RefObject<ComponentRef<typeof ScrollView> | null>,
    private readonly onPage: (page: number) => void,
  ) {
    this.handlers = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => {
        if (
          this.count < 2 ||
          Math.abs(g.dx) < 12 ||
          Math.abs(g.dx) < Math.abs(g.dy) * 1.5
        )
          return false;
        return g.dx < 0 ? this.page < this.count - 1 : this.page > 0;
      },
      onPanResponderGrant: () => claimTouch(),
      onPanResponderMove: (_, g) => {
        claimTouch();
        this.to(
          Math.max(
            0,
            Math.min((this.count - 1) * this.w, this.page * this.w - g.dx),
          ),
          false,
        );
      },
      onPanResponderRelease: (_, g) => {
        const turn =
          Math.abs(g.dx) > this.w * 0.2 || Math.abs(g.vx) > 0.3
            ? g.dx < 0
              ? 1
              : -1
            : 0;
        const next = Math.max(0, Math.min(this.count - 1, this.page + turn));
        this.page = next;
        this.to(next * this.w, true);
        this.onPage(next);
      },
      onPanResponderTerminate: () => this.to(this.page * this.w, true),
    }).panHandlers;
  }

  update(page: number, count: number, w: number) {
    this.page = page;
    this.count = count;
    this.w = w;
  }

  private to(x: number, animated: boolean) {
    this.scroll.current?.scrollTo({ x, animated });
  }
}
