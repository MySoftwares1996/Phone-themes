import sys,shutil,os
P=sys.argv[1]; S=os.environ['S']
shutil.copy(S+'/wish/snooze.ts',P+'/src/controlcenter/snooze.ts')
p=P+'/src/controlcenter/Now.tsx'; s=open(p).read()
def r(a,b):
    global s
    assert s.count(a)==1,a; s=s.replace(a,b)
r("""/** The sending app's own buttons and an answer typed here where it allows one, and snooze. A swipe clears it. */
export function Actions({ n, onSnoozed, onOpen, onClear }: { n: AppNotification; onSnoozed: () => void; onOpen?: () => void; onClear?: () => void }) {""",
"""const ownOf = (n: AppNotification) => (controlCenter?.notificationAction ? (n.actions ?? []) : []);
const waits = (n: AppNotification) => n.clearable && mayWait(n) && !!controlCenter?.snoozeNotification;
/** Whether there is a button for it. Without one it has no arrow: a tap opens it, a swipe clears it. */
const hasButtons = (n: AppNotification) => ownOf(n).length > 0 || waits(n);

/** The sending app's own buttons, an answer typed here where it allows one, and snooze for an app one comes back to. */
export function Actions({ n, onSnoozed }: { n: AppNotification; onSnoozed: () => void }) {""")
r("""  const own = cc?.notificationAction ? (n.actions ?? []) : [];
  const snooze = n.clearable && !!cc?.snoozeNotification;
  // One that runs on and has no button of its own: the arrow would open nothing.
  if (!own.length && !snooze) {
    return onOpen && onClear ? (
      <View style={local.actions}>
        {chip('open', 'Open', onOpen, true)}
        {chip('clear', 'Clear', onClear)}
      </View>
    ) : null;
  }
  return (""","""  return (""")
r("        {own.map((a, i)","        {ownOf(n).map((a, i)")
r("        {snooze && chip(","        {waits(n) && chip(")
r("        {held.n.clearable && !!controlCenter?.snoozeNotification && (","        {waits(held.n) && (")
r("import { Soft } from './Soft';","import { mayWait } from './snooze';\nimport { Soft } from './Soft';")
r("""    // The arrow turns it over: an alarm that rings begins with its buttons in sight, everything else without.
    const open = !stack && (!hidden || !!n.rings) && detailed""","""    const arrow = !stack && hasButtons(n);
    // The arrow turns it over: an alarm that rings begins with its buttons in sight, everything else without.
    const open = arrow && detailed""")
r("""    const toggle = () => {
      if (stack) return openStack(n.packageName);
      setDetailed(""","""    const toggle = () => {
      setDetailed(""")
r("""          {/* The arrow opens the stack, or the whole message and its buttons. */}
          <Soft accessibilityRole="button" accessibilityLabel={stack ? `Show all ${behind.length + 1} from ${name}` : `${open ? 'Hide' : 'Show'} details of ${n.title || name}`}""",
"""          {/* The arrow opens the whole message and its buttons. A stack is opened by a tap anywhere on it. */}
          {arrow && (
          <Soft accessibilityRole="button" accessibilityLabel={`${open ? 'Hide' : 'Show'} details of ${hidden ? name : n.title || name}`}""")
r("""size={19} color={'#FFFFFF'} />
          </Soft>
""","""size={19} color={'#FFFFFF'} />
          </Soft>
          )}
""")
r(" onOpen={() => LauncherKit?.openNotification?.(n.key) && onOpened()} onClear={() => clear([n])} />"," />")
r("""        <PopupLink
          title={held.list.length > 1 ?""","""        {/* Without an arrow this is where all its words are. */}
        {!hasButtons(held.n) && !!held.n.text && !nc.hidden.includes(held.n.packageName) && <PopupLabel>{held.n.text}</PopupLabel>}
        <PopupLink
          title={held.list.length > 1 ?""")
open(p,'w').write(s)

# The card without an arrow keeps its words off its edge.
s=open(p).read()
r("            style={[styles.row, styles.press]}\n","            style={[styles.row, styles.press, !arrow && styles.whole]}\n")
r("  arrow: { marginRight","  whole: { paddingRight: space.lg },\n  arrow: { marginRight")
r("""    const removable = those.filter((n) => n.clearable);
    // What belongs""","""    // What belongs""")
r("""    removable.forEach((n) => LauncherKit?.dismissNotification?.(n.key));
    swept(removable);
    gone(removable);
    // These leave the list when the phone says they have gone: if it refuses, they stay on show.
    those.filter((n) => !n.clearable).forEach((n) => {
      // An alarm is stopped instead, with its own button. One without any stays where it is.
      if (mayRing(n)) endRinging(n);
      else controlCenter?.snoozeNotification?.(n.key, PUT_AWAY_MINUTES);
    });
  };
""","""    const removable = takeOff(those);
    swept(removable);
    gone(removable);
  };
""")
r("""/** What belongs to an app's stack, by name:""","""/** Takes them off the phone. Returns those that have gone; the others leave when the phone says so: if it refuses, they stay on show. */
export function takeOff(those: AppNotification[]): AppNotification[] {
  for (const n of those) {
    if (n.clearable) LauncherKit?.dismissNotification?.(n.key);
    // An alarm is stopped instead, with its own button. One without any stays where it is.
    else if (mayRing(n)) endRinging(n);
    else controlCenter?.snoozeNotification?.(n.key, PUT_AWAY_MINUTES);
  }
  return those.filter((n) => n.clearable);
}

/** What belongs to an app's stack, by name:""")
open(p,'w').write(s)

p=P+'/src/controlcenter/SwipeAway.tsx'; s=open(p).read()
r("function swiping(x: Animated.Value, width: number, off: () => void) {","function swiping(x: Animated.Value, width: number, off: () => void, toRight: boolean) {")
r("|| TextInput.State.currentlyFocusedInput()) return false;","|| (toRight && g.dx < 0) || TextInput.State.currentlyFocusedInput()) return false;")
r("""off the side: `onClear` is called as it is let go. */
export function SwipeAway({ children, onClear }: { children: ReactNode; onClear: () => void }) {""","""off the side: `onClear` is called as it is let go. `toRight`: not to the left. */
export function SwipeAway({ children, onClear, toRight = false }: { children: ReactNode; onClear: () => void; toRight?: boolean }) {""")
r("swiping(x, width, off), [x, width, off]","swiping(x, width, off, toRight), [x, width, off, toRight]")
open(p,'w').write(s)

p=P+'/src/controlcenter/IconsPopup.tsx'; s=open(p).read()
r("import { byApp } from './Now';\nimport { Soft } from './Soft';\n","import { byApp, takeOff } from './Now';\nimport { Soft } from './Soft';\nimport { SoftList, type Going } from './SoftList';\nimport { SwipeAway } from './SwipeAway';\n")
r("type Shown = { items: AppNotification[]; now: number; hidden: string[]; open: (n: AppNotification) => void };","type Shown = { items: AppNotification[]; now: number; hidden: string[]; open: (n: AppNotification) => void; clear: (n: AppNotification) => void; ways: ReadonlyMap<string, Going> };")
r("function Line({ n, i, newest, now, hidden, open }: { n: AppNotification; i: number; newest: boolean; now: number; hidden: boolean; open: Shown['open'] }) {","function Line({ n, i, newest, now, hidden, open, clear }: { n: AppNotification; i: number; newest: boolean; now: number; hidden: boolean; open: Shown['open']; clear: Shown['clear'] }) {")
r("accessibilityLabel={`${title}. ${hidden ? '' : n.text}`} onPress={() => open(n)} style={styles.line}>","accessibilityLabel={`${title}. ${hidden ? '' : n.text}`} accessibilityActions={[{ name: 'clear', label: 'Clear' }]} onAccessibilityAction={(e) => e.nativeEvent.actionName === 'clear' && clear(n)} onPress={() => open(n)} style={styles.line}>")
r("""function Lines({ items, now, hidden, open }: Shown) {
  const newest = Math.max(...items.map((n) => n.postTime));
""","""/** One under another. A swipe to the right clears one, and those below it move up. */
function Lines({ items, now, hidden, open, clear, ways }: Shown) {
  const newest = Math.max(...items.map((n) => n.postTime));
  const entries = items.map((n, i) => ({
    key: n.key,
    node: (
      <SwipeAway toRight onClear={() => clear(n)}>
        <Line n={n} i={i} newest={items.length > 1 && n.postTime === newest} now={now} hidden={hidden.includes(n.packageName)} open={open} clear={clear} />
      </SwipeAway>
    ),
  }));
""")
r("""      {items.map((n, i) => (
        <Line key={n.key} n={n} i={i} newest={items.length > 1 && n.postTime === newest} now={now} hidden={hidden.includes(n.packageName)} open={open} />
      ))}
""","""      <SoftList entries={entries} ways={ways} gap={2} />
""")
r("paddingBottom: 12, gap: 2 },","paddingBottom: 12 },")
r("function Apps({ items, now, hidden, open }: Shown) {","function Apps({ items, ...shown }: Shown) {")
r("<Lines key={list[0].packageName} items={list} now={now} hidden={hidden} open={open} />","<Lines key={list[0].packageName} {...shown} items={list} />")
r("  const items = useMemo(() => inOrder(all.filter((n) => !muted.some((m) => m.packageName === n.packageName))), [all, muted]);","""  // Cleared here: gone at once, without waiting for the phone to say so.
  const [cleared, setCleared] = useState<string[]>([]);
  const items = useMemo(() => inOrder(all.filter((n) => !cleared.includes(`${n.key} ${n.postTime}`) && !muted.some((m) => m.packageName === n.packageName))), [all, muted, cleared]);
  const [ways, setWays] = useState<ReadonlyMap<string, Going>>(new Map());
  const clear = (n: AppNotification) => {
    setWays(new Map([[n.key, 'thrown']]));
    const gone = takeOff([n]).map((g) => `${g.key} ${g.postTime}`);
    setCleared((before) => [...before, ...gone]);
  };""")
r("const shown = { items, now, hidden, open };","const shown = { items, now, hidden, open, clear, ways };")
r("""with what those apps
 * have to say. A tap on one opens it;""","""with what those apps
 * have to say. A tap on one opens it, a swipe to the right clears it;""")
open(p,'w').write(s)

p=P+'/src/lockscreen/LockScreen.tsx'; s=open(p).read()
r("""but for the words at the foot. "2 more" stands over those:
  // its room is kept""","""but for the words at the foot. "2 more" stands at the
  // right, over that button or in its place: its room is kept""")
r("  const foot = long ? MORE_HEIGHT : edit || config.left !== 'none' || config.right !== 'none' ? BUTTONS_HEIGHT : HINT_HEIGHT;","""  const buttons = edit || config.left !== 'none' || config.right !== 'none';
  const moreAt = config.right === 'none' ? 14 : BUTTONS_HEIGHT - 4;
  const foot = long && config.right !== 'none' ? moreAt + MORE_HEIGHT : buttons ? BUTTONS_HEIGHT : HINT_HEIGHT;""")
r("""style={[styles.atFoot, { bottom: Math.max(insets.bottom, 12) + HINT_TOP, opacity: fade }]}>
          <Press""","""style={[styles.moreAt, { bottom: Math.max(insets.bottom, 12) + moreAt, opacity: fade }]}>
          <Press""")
r("style={styles.moreLine}>","hitSlop={6} style={[styles.clearChip, styles.moreChip]}>")
r("<Text style={styles.moreText}>{more} more</Text>\n            <Ionicons name=\"chevron-down\" size={15}","<Text style={styles.clearChipText}>{more} more</Text>\n            <Ionicons name=\"chevron-down\" size={16}")
r("""for "Swipe up to unlock", which ends HINT_TOP over the foot, and for "2 more" on it. */
const HINT_HEIGHT = 62;
const HINT_TOP = 52;
const MORE_HEIGHT = 88;
""","""for "Swipe up to unlock". */
const HINT_HEIGHT = 62;
/** "2 more" over the right button, with a hair of space above it: a card more has room so. */
const MORE_HEIGHT = 24;
""")
r("""  moreLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 18, paddingVertical: 10 },
  moreText: { color: '#fff', fontSize: 13, fontWeight: '600', ...LIFT },
""","""  // In line with "Clear all".
  moreAt: { position: 'absolute', right: 20 },
  moreChip: { minHeight: 32 },
  moreText: { color: '#fff', ...LIFT },
""")
open(p,'w').write(s)
