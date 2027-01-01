package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.app.Notification
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.ApplicationInfo
import android.content.pm.ComponentInfo
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.service.notification.StatusBarNotification
import android.util.Log
import android.view.Window
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import java.util.concurrent.Executors

/**
 * Pause and Stop for the phone's own screen recorder, from the pill's card. That recorder gives its notification no buttons
 * and tells nobody how it is: its own small toolbar on the screen has them, and they are pressed there. Each way is tried
 * until one has really worked; a recording that is stopped takes its notification away.
 *
 * ColorOS shows no toolbar while it records, only a small time beside the camera, under the launcher's own pill (the owner's
 * films of 30 Dec). Its recorder stops at a message of its own, and its card, called up, has the buttons. It is started by its
 * switch in the quick settings, as Wi-Fi is; never by the side bar at the edge of the screen (the owner, 31 Dec).
 *
 * In the owner's film of 31 Dec, 11:15 pm, the message was not minded and the switch only called its card up. That is there for
 * half a second in the film and then no more, as it keeps itself out of films: it is pressed by its place where it can't be read.
 */
internal object PhoneRecorder {
  private const val TAG = "PhoneThemes"
  private val main = Handler(Looper.getMainLooper())
  private val worker by lazy { Executors.newSingleThreadExecutor() }
  @Volatile private var busy = false

  /** It stands still, by this card's own button or as its toolbar says; and since when. */
  @Volatile var paused = false
    private set
  private var pausedAt = 0L
  /** How long it has stood still before, all together. */
  private var lost = 0L
  /** Stop was pressed, and the film is not saved yet. */
  @Volatile var stopping = false
    private set

  /** Its notification has gone: the next recording starts anew. */
  fun ended() {
    paused = false
    stopping = false
    lost = 0L
  }

  /** Whether this app is the phone's own screen recorder. */
  fun isIt(context: Context, app: String): Boolean = app == RecentList.tune(context).optString("recorder") || ITS_OWN.containsMatchIn(app) &&
    runCatching { context.packageManager.getApplicationInfo(app, 0).flags and ApplicationInfo.FLAG_SYSTEM != 0 }.getOrDefault(false)

  /** Its notification, there for as long as it records; null when it does not. */
  fun going(context: Context): StatusBarNotification? =
    runCatching { NotificationCenterService.instance?.activeNotifications?.firstOrNull { it.isOngoing && isIt(context, it.packageName) } }.getOrNull()

  /** How long it has been going on, in seconds, for finding that very time on the screen. */
  private fun ran(began: Long): List<Int> {
    if (began == 0L) return emptyList()
    val all = SystemClock.elapsedRealtime() - began
    return listOf(if (paused) stands(began) else all - lost, all).map { (it / 1000).toInt() }.distinct()
  }

  /** What its clock is to be moved by, and where it stands still. */
  val behind: Long get() = lost
  fun stands(began: Long): Long = (pausedAt - began - lost).coerceAtLeast(0)

  private fun set(on: Boolean) {
    if (on == paused) return
    val now = SystemClock.elapsedRealtime()
    if (on) pausedAt = now else lost += now - pausedAt
    paused = on
  }

  // ---- What is found on the screen ----

  private val PAUSES = Regex("\\bpaus|suspend", RegexOption.IGNORE_CASE)
  private val GOES_ON = Regex("resum|continu|\\bplay\\b", RegexOption.IGNORE_CASE)
  private val STOPS = Regex("\\bstop|finish|\\bend\\b|\\bdone\\b|complete", RegexOption.IGNORE_CASE)
  private val STARTS = Regex("\\bstart|\\bbegin|^\\s*record\\b", RegexOption.IGNORE_CASE)
  /** A button without a word, by what its makers call it. */
  private val RECORDS = Regex("start|begin|(btn|button|iv|image|img)_?rec|rec(ord)?_?(btn|button|iv|icon)", RegexOption.IGNORE_CASE)
  private val TIME = Regex("\\d:\\d\\d")
  private val ITS_OWN = Regex("screen.?rec", RegexOption.IGNORE_CASE)

  private fun words(n: AccessibilityNodeInfo) = listOfNotNull(n.contentDescription, n.text).joinToString(" ") + " " + n.viewIdResourceName?.substringAfterLast('/').orEmpty().replace('_', ' ')
  private fun place(n: AccessibilityNodeInfo) = Rect().also { n.getBoundsInScreen(it) }

  /** Everything in the recorder's own windows, and in the small ones of the phone's own bar (its capsule). */
  private fun nodes(service: AccessibilityService, app: String): List<AccessibilityNodeInfo> {
    val tall = service.resources.displayMetrics.heightPixels
    val found = ArrayList<AccessibilityNodeInfo>()
    for (w in service.windows.sortedByDescending { it.layer }) {
      if (w.type == AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY) continue
      val root = w.root ?: continue
      val from = root.packageName?.toString() ?: continue
      val its = from == app || ITS_OWN.containsMatchIn(from)
      if (!its && (from != "com.android.systemui" || Rect().also(w::getBoundsInScreen).height() > tall / 2)) continue
      var i = found.size
      found += root
      val most = found.size + 160
      while (i < found.size && found.size < most) {
        val n = found[i++]
        for (k in 0 until n.childCount) n.getChild(k)?.let { found += it }
      }
    }
    return found
  }

  private fun press(service: AccessibilityService, n: AccessibilityNodeInfo): Boolean {
    val button = generateSequence(n) { it.parent }.take(4).firstOrNull { it.isClickable }
    if (button?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true) return true
    val at = place(n)
    return !at.isEmpty && tap(service, at.exactCenterX(), at.exactCenterY())
  }

  private fun its(n: AccessibilityNodeInfo, app: String) = n.packageName?.toString().let { it == app || it != null && ITS_OWN.containsMatchIn(it) }

  /** [wanted] by its words or its name; or by its place among the recorder's own buttons ("#1" is the first), where an air update has said so. */
  private fun find(service: AccessibilityService, app: String, wanted: Regex): AccessibilityNodeInfo? {
    val all = nodes(service, app).filter { it.isVisibleToUser && !place(it).isEmpty }
    val named = all.filter { wanted.containsMatchIn(words(it)) }
    (named.firstOrNull { its(it, app) } ?: named.firstOrNull())?.let { return it }
    val number = (if (wanted === STOPS) "recorderStop" else "recorderPause").let { RecentList.tune(service).optInt(it, 0) }
    return all.filter { its(it, app) && it.isClickable }.sortedBy { place(it).left + place(it).top }.getOrNull(number - 1)
  }

  /** What its windows look like, without any words of other apps: for the problem report. */
  private fun report(service: AccessibilityService, app: String) = runCatching {
    val all = nodes(service, app).filter { it.isClickable || it.contentDescription != null }.take(14)
    Log.w(TAG, "recorder: $app; windows " + service.windows.joinToString(" ") { w -> Rect().also(w::getBoundsInScreen).let { "${w.type}:${w.root?.packageName?.toString()?.substringAfterLast('.')}:${it.left},${it.top},${it.right},${it.bottom}" } })
    Log.w(TAG, "recorder: ${all.size} buttons: " + all.joinToString("; ") { "${it.packageName?.toString()?.substringAfterLast('.')} ${it.className?.toString()?.substringAfterLast('.')} \"${words(it).trim().take(40)}\"" })
  }

  /** Pressed on its toolbar. Drawn in to a small capsule, that has to be opened first. */
  private fun onToolbar(service: AccessibilityService, app: String, wanted: Regex): Boolean {
    find(service, app, wanted)?.let { return press(service, it) }
    // The only thing there is to press, or what shows the time: never one of several buttons without a name.
    val mine = nodes(service, app).filter { its(it, app) && !place(it).isEmpty }
    val capsule = mine.filter { it.isClickable }.singleOrNull() ?: mine.firstOrNull { TIME.containsMatchIn(it.text ?: "") } ?: return false
    if (!press(service, capsule)) return false
    for (k in 0..7) {
      SystemClock.sleep(110)
      find(service, app, wanted)?.let { return press(service, it) }
    }
    return false
  }

  // ---- ColorOS: a card that comes when it is called ----

  /** One of the phone's own windows, or the recorder's: never an app's page, nor this service's own pill. */
  private fun trees(service: AccessibilityService, app: String): List<List<AccessibilityNodeInfo>> =
    service.windows.sortedByDescending { it.layer }.filter { it.type != AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY }.mapNotNull { w ->
      val root = w.root ?: return@mapNotNull null
      val from = root.packageName?.toString() ?: return@mapNotNull null
      if (w.type == AccessibilityWindowInfo.TYPE_APPLICATION && from != app || from == service.packageName) return@mapNotNull null
      val found = arrayListOf(root)
      var i = 0
      while (i < found.size && found.size < 260) {
        val n = found[i++]
        for (k in 0 until n.childCount) n.getChild(k)?.let { found += it }
      }
      found.filter { it.isVisibleToUser && !place(it).isEmpty }
    }

  private fun things(service: AccessibilityService, tree: List<AccessibilityNodeInfo>): List<RecorderCard.Thing> {
    val dp = service.resources.displayMetrics.density
    return tree.map { n ->
      val at = place(n)
      val said = listOfNotNull(n.contentDescription, n.text).joinToString(" ").trim()
      RecorderCard.Thing(at.left / dp, at.top / dp, at.right / dp, at.bottom / dp, words(n), (n.text ?: n.contentDescription ?: "").toString(), said.isEmpty(), n.isClickable)
    }
  }

  /** Pressed on its card, if that is there. */
  private fun onCard(service: AccessibilityService, app: String, began: Long, wanted: Regex): Boolean {
    val ran = ran(began)
    for (tree in trees(service, app)) {
      val at = RecorderCard.button(things(service, tree), ran, wanted, wanted === STOPS)
      if (at >= 0) return press(service, tree[at])
    }
    return false
  }

  /**
   * The card is there but tells the service nothing of what is in it: the finger's way, on the places it has in the owner's film.
   * Only where a window of the phone that is no app and no taller than such a card lies there, or a small one of the recorder's own.
   */
  private fun onItsPlace(service: AccessibilityService, app: String, wanted: Regex): Boolean {
    if (!oplus(app)) return false
    val dp = service.resources.displayMetrics.density
    val screen = wholeScreen(service)
    // Where the owner's finger pressed Stop, at the end of four films: 41 to 53 dp from the right edge, 115 to 123 from the top.
    val x = (screen.width() - (if (wanted === STOPS) 49 else 105) * dp).toInt()
    val y = (119 * dp).toInt()
    val at = Rect()
    val there = service.windows.any { w ->
      w.getBoundsInScreen(at)
      if (w.type == AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY || !at.contains(x, y) || at.height() !in (56 * dp).toInt()..(screen.height() * 2 / 5)) return@any false
      val from = runCatching { w.root?.packageName?.toString() }.getOrNull()
      if (from != null && (from == app || ITS_OWN.containsMatchIn(from))) true
      else w.type == AccessibilityWindowInfo.TYPE_SYSTEM && from != service.packageName && at.height() >= 90 * dp
    }
    if (!there) return false
    Log.w(TAG, "recorder: its card is pressed by place")
    return tap(service, x.toFloat(), y.toFloat())
  }

  private fun tap(service: AccessibilityService, x: Float, y: Float): Boolean {
    val path = Path().apply { moveTo(x, y) }
    return service.dispatchGesture(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, 60)).build(), null, null)
  }

  /** The whole screen: the service's own measure leaves out the side of the camera on a phone that lies on its side. */
  private fun wholeScreen(service: AccessibilityService): Rect = if (Build.VERSION.SDK_INT >= 30) service.getSystemService(WindowManager::class.java).maximumWindowMetrics.bounds
  else service.resources.displayMetrics.let { Rect(0, 0, it.widthPixels, it.heightPixels) }

  /** Calls its card up as a tap on it would, and presses what is [wanted] on it. */
  private fun calledUp(service: AccessibilityService, app: String, n: Notification, began: Long, wanted: Regex): Boolean {
    fun came() = until(1400) { onCard(service, app, began, wanted) } || onItsPlace(service, app, wanted)
    for (tree in trees(service, app)) {
      val at = RecorderCard.capsule(things(service, tree), ran(began))
      if (at < 0) continue
      Log.w(TAG, "recorder: its small time is pressed")
      if (press(service, tree[at]) && came()) return true
    }
    val open = n.contentIntent ?: return false
    // One that opens a page of its own (its settings) would only be in the way, and in the film.
    if (Build.VERSION.SDK_INT >= 31 && open.isActivity) return false
    return runCatching { open.send() }.isSuccess && came()
  }

  // ---- Its switch ----

  /** Its switch in the quick settings. True as soon as [met]; [meanwhile] is done until then. */
  private fun byTile(service: AccessibilityService, screen: Window?, meanwhile: () -> Unit = {}, most: Long = PRESSED_MS, met: () -> Boolean): Boolean {
    val pressed = java.util.concurrent.atomic.AtomicReference<Boolean?>(null)
    main.post { QuickTap.press(service, "record", screen) { pressed.set(it) } }
    var since = 0L
    val end = SystemClock.uptimeMillis() + 14_000
    while (SystemClock.uptimeMillis() < end) {
      if (runCatching(met).getOrDefault(false)) return true
      val now = SystemClock.uptimeMillis()
      when (pressed.get()) {
        false -> return false
        true -> if (since == 0L) since = now else if (now - since > most) return false
        null -> {}
      }
      runCatching(meanwhile)
      SystemClock.sleep(90)
    }
    return false
  }

  /** So long after the press it may count down, and put up its notification. */
  private const val PRESSED_MS = 8000L
  /** So long after it the card that it has called up may take, and the film may be saved. */
  private const val STOPPED_MS = 5500L

  private fun oplus(app: String) = app.startsWith("com.oplus.") || app.startsWith("com.coloros.")

  /** ColorOS's recorder ends the film and saves it when it hears this (known from version 17; no other recorder minds it). */
  private fun byMessage(service: AccessibilityService, app: String): Boolean = oplus(app) && runCatching {
    service.sendBroadcast(Intent("$app.ACTION_STOP_SCREEN_RECORDING").setPackage(app).addFlags(Intent.FLAG_RECEIVER_FOREGROUND))
  }.isSuccess

  /**
   * The recorder opened as from the home screen: while it records that calls its card up. Only its own front doors, which it is
   * used to being opened by: anything else of it might end the recorder, and the film with it.
   */
  private fun byItsDoor(service: AccessibilityService, app: String, press: () -> Boolean): Boolean {
    if (!oplus(app)) return false
    val pm = service.packageManager
    val main = Intent(Intent.ACTION_MAIN).setPackage(app)
    val doors = (listOfNotNull(pm.getLaunchIntentForPackage(app)) + pm.queryIntentActivities(main, 0)
      .filter { it.activityInfo.exported && it.activityInfo.permission == null && !NO_DOOR.containsMatchIn(it.activityInfo.name) }
      .map { Intent(main).setClassName(app, it.activityInfo.name) }).distinctBy { it.component?.className }.take(2)
    for (door in doors) {
      Log.w(TAG, "recorder: opened by ${door.component?.shortClassName}")
      runCatching { service.startActivity(door.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)) }.getOrNull() ?: continue
      if (until(1500, press)) return true
      // A whole page of it is of no use, and is not to be left standing there.
      val tall = wholeScreen(service).height()
      val page = service.windows.any { w -> w.type == AccessibilityWindowInfo.TYPE_APPLICATION && w.isActive && Rect().also(w::getBoundsInScreen).height() > tall / 2 && w.root?.packageName == app }
      if (page) service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
    }
    return false
  }
  private val NO_DOOR = Regex("setting|permission|privacy|about|guide|help|statement", RegexOption.IGNORE_CASE)

  /** What the recorder can be asked by, for the problem report: names of its parts, nothing of the person's. */
  private fun parts(service: AccessibilityService, app: String) = runCatching {
    val all = service.packageManager.getPackageInfo(app, PackageManager.GET_ACTIVITIES or PackageManager.GET_SERVICES or PackageManager.GET_RECEIVERS)
    fun said(what: String, of: Array<out ComponentInfo>?) {
      val open = of.orEmpty().filter { it.exported }
      Log.w(TAG, "recorder: $what " + open.joinToString(" ") { c ->
        val lock = (c as? ActivityInfo)?.permission ?: (c as? ServiceInfo)?.permission
        c.name.removePrefix(app) + if (lock == null) "" else "(${lock.substringAfterLast('.')})"
      })
    }
    Log.w(TAG, "recorder: version ${all.versionName}")
    said("pages", all.activities)
    said("services", all.services)
    said("receivers", all.receivers)
  }

  private fun byNotification(n: Notification, wanted: Regex): Boolean {
    val intent: PendingIntent = n.actions.orEmpty().firstOrNull { it.title != null && wanted.containsMatchIn(it.title) }?.actionIntent ?: return false
    return runCatching { intent.send() }.isSuccess
  }

  private fun until(time: Long, met: () -> Boolean): Boolean {
    val end = SystemClock.uptimeMillis() + time
    while (SystemClock.uptimeMillis() < end) {
      if (runCatching(met).getOrDefault(false)) return true
      SystemClock.sleep(90)
    }
    return false
  }

  // ---- The two buttons ----

  /** [began]: what its clock counts from, 0 if it has none. [changed]: the card is to be drawn anew. */
  fun pause(service: AccessibilityService, app: String, n: Notification, began: Long, changed: () -> Unit) {
    if (busy) return
    busy = true
    val on = !paused
    // Shown at once; taken back where the recorder does not follow.
    set(on)
    changed()
    worker.execute {
      val wanted = if (on) PAUSES else GOES_ON
      val ok = runCatching {
        byNotification(n, wanted) || onToolbar(service, app, wanted) ||
          // One button for both, with one name; or it was paused on the toolbar itself, before this card knew.
          (if (on) find(service, app, GOES_ON) != null else onToolbar(service, app, PAUSES)) ||
          onCard(service, app, began, wanted) || calledUp(service, app, n, began, wanted)
      }.getOrDefault(false)
      Log.w(TAG, "recorder: ${if (on) "pause" else "resume"} ${if (ok) "pressed" else "not found"}")
      if (!ok) report(service, app)
      busy = false
      main.post {
        if (!ok) { set(!on); AppWindows.tell(service, if (on) "Your phone’s recorder didn’t show its Pause button" else "Your phone’s recorder didn’t show its Resume button") }
        changed()
      }
    }
  }

  /** The button of the Control Center: it starts, or stops what is going on. */
  fun toggle(service: AccessibilityService, screen: Window?): String {
    // Put away for a day it tells of no recording: neither here nor in the pill.
    Ringing.bringBack()
    val now = going(service)
    if (now == null) start(service, screen) else {
      val began = if (now.notification.`when` > 0) SystemClock.elapsedRealtime() + now.notification.`when` - System.currentTimeMillis() else 0L
      stop(service, now.packageName, now.notification, began, { runs(now) }) { OwnScreens.strip?.reread() }
    }
    return "ok"
  }

  fun runs(sbn: StatusBarNotification) =
    runCatching { NotificationCenterService.instance?.activeNotifications?.any { it.key == sbn.key && it.isOngoing } }.getOrNull() == true

  /**
   * ColorOS's recorder begins as soon as its page is opened as from the home screen (known from version 17, where its quick switch
   * only calls up a small bar, and may not be among the switches at all). True: it records.
   */
  private fun byDoor(service: AccessibilityService, begin: () -> Unit, met: () -> Boolean): Boolean {
    val pm = service.packageManager
    for (app in DOORS) {
      val page = runCatching { pm.getActivityInfo(ComponentName(app, "$app.MainActivity"), 0) }.getOrNull() ?: continue
      val lock = page.permission
      if (!page.exported || lock != null && service.checkSelfPermission(lock) != PackageManager.PERMISSION_GRANTED) {
        Log.w(TAG, "recorder: its door is shut (${lock?.substringAfterLast('.') ?: "not for others"})")
        continue
      }
      val opened = runCatching {
        service.startActivity(Intent().setClassName(app, page.name).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION))
      }.onFailure { Log.w(TAG, "recorder: its door did not open (${it.javaClass.simpleName})") }.isSuccess
      if (!opened) continue
      // It may ask for something first, and counts down.
      if (until(DOOR_MS) { begin(); met() }) return true
      Log.w(TAG, "recorder: its door opened, and nothing was recorded")
      // A question of its own (the first time: its terms, the microphone) is the person's to answer.
      if (until(ASKS_MS) { !inFront(service, app) || met() } && met()) return true
      if (inFront(service, app)) service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
      return met()
    }
    return false
  }
  private val DOORS = listOf("com.oplus.screenrecorder", "com.coloros.screenrecorder")
  private const val DOOR_MS = 7000L
  private const val ASKS_MS = 12_000L
  private fun inFront(service: AccessibilityService, app: String) =
    service.windows.any { it.type == AccessibilityWindowInfo.TYPE_APPLICATION && it.isActive && it.root?.packageName == app }

  private fun start(service: AccessibilityService, screen: Window?) {
    if (busy) return
    busy = true
    worker.execute {
      fun runs() = going(service) != null
      // Where it asks for one more press first, that is given: once.
      var asked = false
      fun begin() {
        if (asked) return
        val button = nodes(service, "").filter { it.isVisibleToUser && it.packageName?.let(ITS_OWN::containsMatchIn) == true && !place(it).isEmpty }
          .let { all -> all.firstOrNull { STARTS.containsMatchIn(words(it)) } ?: all.firstOrNull { it.isClickable && RECORDS.containsMatchIn(it.viewIdResourceName?.substringAfterLast('/').orEmpty()) } } ?: return
        Log.w(TAG, "recorder: asks for a press, ${words(button).trim().take(40)}")
        asked = press(service, button)
      }
      var way = "its own door"
      var runs = runCatching { byDoor(service, ::begin, ::runs) }.getOrDefault(false)
      if (!runs) {
        way = "its switch"
        asked = false
        runs = runCatching { byTile(service, screen, ::begin, met = ::runs) }.getOrDefault(false)
      }
      Log.w(TAG, "recorder: ${if (runs) "started by $way" else "did not start"}")
      if (!runs) {
        report(service, "")
        DOORS.firstOrNull { runCatching { service.packageManager.getPackageInfo(it, 0) }.isSuccess }?.let { parts(service, it) }
        AppWindows.tell(service, "Your phone’s recorder didn’t start. Please add “Screen recording” to the phone’s quick settings")
      }
      busy = false
    }
  }

  /** [runs]: whether its notification is still there. Stopped, it saves the film by itself. */
  fun stop(service: AccessibilityService, app: String, n: Notification, began: Long, runs: () -> Boolean, changed: () -> Unit) {
    if (busy) return
    busy = true
    // Said at once: the film may take a moment to be saved.
    stopping = true
    changed()
    main.post { OwnScreens.strip?.fold() }
    val pressed = SystemClock.uptimeMillis()
    worker.execute {
      // The film is written to the end first: with its toolbar gone it has heard, however long that takes.
      fun gone() = until(5000) { !runs() || nodes(service, app).none { its(it, app) } && find(service, app, STOPS) == null }
      fun over(time: Long = 5000) = until(time) { !runs() }
      val way = runCatching {
        when {
          byNotification(n, STOPS) && gone() -> "its notification"
          byMessage(service, app) && over(1000) -> "its message"
          onToolbar(service, app, STOPS) && gone() -> "its toolbar"
          onCard(service, app, began, STOPS) && over() -> "its card"
          !runs() -> "itself"
          calledUp(service, app, n, began, STOPS) && over() -> "its card, called up"
          // Its switch in the phone's quick settings: never while the film may be on its way already, it would start a new one.
          over(2500 - (SystemClock.uptimeMillis() - pressed)) -> "itself, late"
          else -> {
            report(service, app)
            // The switch, or the recorder's own door, may only call its card up: read there, or pressed by its place, twice at most.
            var read = false
            var blind = 0
            var at = 0L
            val card = {
              val now = SystemClock.uptimeMillis()
              if (!read && onCard(service, app, began, STOPS)) { read = true; at = now }
              // Never while Android's own panel is still there: the finger would come down on that.
              else if (blind < 2 && now - at > 1300 && !QuickTap.busy && onItsPlace(service, app, STOPS)) { blind++; at = now }
              at != 0L
            }
            if (byTile(service, null, { card() }, STOPPED_MS) { !runs() }) "the quick settings"
            // Pressed only just now: the film is on its way.
            else if (at != 0L && over(3000)) "its card, called up by the quick settings"
            else {
              report(service, app)
              read = false
              blind = 0
              at = 0L
              if (byItsDoor(service, app) { !runs() || card() } && over(4000)) "its own door" else null
            }
          }
        }
      }.getOrNull()
      Log.w(TAG, "recorder: ${way?.let { "stopped by $it" } ?: "still runs"}")
      busy = false
      stopping = false
      if (way == null) {
        report(service, app)
        parts(service, app)
        AppWindows.tell(service, "Your phone’s recorder didn’t stop. Please use its own button")
      }
      main.post(changed)
    }
  }
}
