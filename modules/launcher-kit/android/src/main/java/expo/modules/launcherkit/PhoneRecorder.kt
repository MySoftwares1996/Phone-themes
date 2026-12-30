package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Bitmap
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.service.notification.StatusBarNotification
import android.util.Log
import android.view.Display
import android.view.Window
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.math.abs

/**
 * Pause and Stop for the phone's own screen recorder, from the pill's card. That recorder gives its notification no buttons
 * and tells nobody how it is: its own small toolbar on the screen has them, and they are pressed there. Each way is tried
 * until one has really worked; a recording that is stopped takes its notification away.
 *
 * ColorOS shows no toolbar while it records, only a small time beside the camera, under the launcher's own pill (the owner's
 * films of 30 Dec). Its recorder stops at a message of its own, and its card, called up, has the buttons. Its switch in the quick
 * settings did nothing in those films; the side bar at the edge of the screen did, for the start and for the card.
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
   * Only where a window of the phone that is no app and no taller than such a card lies there.
   */
  private fun onItsPlace(service: AccessibilityService, app: String, wanted: Regex, called: Boolean = false): Boolean {
    if (!oplus(app)) return false
    val dp = service.resources.displayMetrics.density
    val screen = wholeScreen(service)
    // Where the owner's finger pressed Stop, at the end of three films: 41 to 53 dp from the right edge, 115 to 121 from the top.
    val x = (screen.width() - (if (wanted === STOPS) 48 else 105) * dp).toInt()
    val y = (118 * dp).toInt()
    val at = Rect()
    val there = service.windows.any { w ->
      w.getBoundsInScreen(at)
      w.type == AccessibilityWindowInfo.TYPE_SYSTEM && at.contains(x, y) && at.height() in (90 * dp).toInt()..(screen.height() * 2 / 5)
    }
    // Its sign in the side bar was pressed just now, which brings the card for certain; its window need not say that it is there.
    if (!there && !(called && screen.height() > screen.width())) return false
    Log.w(TAG, "recorder: its card is pressed by place${if (there) "" else ", unseen"}")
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

  // ---- ColorOS: the side bar at the edge of the screen ----

  private val SIDE = Regex("side_?bar|edge_?panel", RegexOption.IGNORE_CASE)
  /** The makers whose phones have ColorOS, under this name or another. An air update can say "sideBar" for a phone of another one. */
  private val OPPO = Regex("oppo|oplus|oneplus|realme", RegexOption.IGNORE_CASE).containsMatchIn(Build.MANUFACTURER + " " + Build.BRAND)
  private fun hasBar(context: Context) = RecentList.tune(context).optBoolean("sideBar", OPPO)

  /** The screen as it is now, for finding by its look what tells nothing of itself. */
  private fun look(service: AccessibilityService): SideLook? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
    val per = 2f
    val scale = per / service.resources.displayMetrics.density
    for (k in 0..4) {
      val got = ArrayBlockingQueue<Any>(1)
      runCatching {
        service.takeScreenshot(Display.DEFAULT_DISPLAY, { it.run() }, object : AccessibilityService.TakeScreenshotCallback {
          override fun onSuccess(result: AccessibilityService.ScreenshotResult) {
            got.offer(runCatching { result.hardwareBuffer.use { Bitmap.wrapHardwareBuffer(it, result.colorSpace)?.copy(Bitmap.Config.ARGB_8888, false) } }.getOrNull() ?: false)
          }

          // Asked twice within a third of a second, as the bar has just looked too.
          override fun onFailure(error: Int) { got.offer(error == AccessibilityService.ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT) }
        })
      }.onFailure { return null }
      when (val shot = got.poll(1500, TimeUnit.MILLISECONDS)) {
        is Bitmap -> {
          val small = Bitmap.createScaledBitmap(shot, (shot.width * scale).toInt(), (shot.height * scale).toInt(), true)
          val px = IntArray(small.width * small.height)
          small.getPixels(px, 0, small.width, 0, 0, small.width, small.height)
          return SideLook(px, small.width, small.height, per)
        }
        true -> SystemClock.sleep(150)
        else -> return null
      }
    }
    return null
  }

  /**
   * As the person does it: the side bar is pulled out by its handle and "Screen recording" pressed. That starts the recorder, and
   * calls up its card while it is at work. Where its windows tell nothing (the owner's film of 30 Dec, 11:13 pm: the handle was at
   * the edge and not found), both are looked for in a picture of the screen.
   */
  private fun bySideBar(service: AccessibilityService): Boolean {
    val dp = service.resources.displayMetrics.density
    val screen = wholeScreen(service)
    val seeks = hasBar(service)
    fun bounds(w: AccessibilityWindowInfo) = Rect().also(w::getBoundsInScreen)
    fun its() = service.windows.filter { w -> w.type != AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY && w.root?.packageName?.let { SIDE.containsMatchIn(it) } == true }
    fun entry() = its().firstNotNullOfOrNull { w -> w.root?.findAccessibilityNodeInfosByText("screen rec")?.firstOrNull { it.isVisibleToUser && !place(it).isEmpty } }
    fun isOut() = its().any { bounds(it).width() > 60 * dp }
    entry()?.let { return press(service, it) }

    // Where the handle may stand, the surest place first; the next one is asked for only when that one led to nothing.
    fun named() = its().map(::bounds).firstOrNull { it.width() in 1..(60 * dp).toInt() && it.height() < 260 * dp }
    fun seen() = (if (seeks) look(service)?.handle() else null)?.let { h ->
      Log.w(TAG, "recorder: the side bar's handle is seen at ${h.x.toInt()}, ${h.y.toInt()}")
      Rect(((h.x - 2) * dp).toInt(), ((h.y - 30) * dp).toInt(), ((h.x + 2) * dp).toInt(), ((h.y + 30) * dp).toInt())
    }
    // A slim window at the edge that does not say whose it is.
    fun slim() = if (!seeks) null else service.windows.filter { it.type != AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY && it.root?.packageName == null }.map(::bounds).firstOrNull {
      it.width() in 1..(44 * dp).toInt() && it.height() in (60 * dp).toInt()..(260 * dp).toInt() && it.height() >= 2 * it.width() &&
        (it.left <= screen.left + 2 * dp || it.right >= screen.right - 2 * dp)
    }
    val places = sequence {
      yield(named())
      yield(seen())
      yield(slim())
      // A page of the launcher's own may have no handle at its edge: it makes way.
      val panel = PanelActivity.front?.get()?.takeIf { PanelActivity.visible }
      if (panel != null) {
        main.post { panel.finish() }
        until(700) { !PanelActivity.visible }
        SystemClock.sleep(250)
        yield(named())
        yield(seen())
      }
      // Over the launcher's own pages a finger at the edge does nothing else: there it is tried where the handle stands on this phone.
      if (seeks && OwnScreens.front != null && screen.height() > screen.width()) yield(Rect(screen.right - (8 * dp).toInt(), (88 * dp).toInt(), screen.right, (148 * dp).toInt()))
    }

    var before: Rect? = null
    for (at in places.filterNotNull().take(4)) {
      val right = at.centerX() > screen.width() / 2
      // Pulled there a moment ago, and nothing else is in front now.
      if (before != null && abs(at.exactCenterY() - before.exactCenterY()) < 14 * dp && right == before.centerX() > screen.width() / 2 && !PanelActivity.visible) continue
      before = at
      val x = at.centerX().coerceIn((3 * dp).toInt(), screen.width() - (3 * dp).toInt()).toFloat()
      val path = Path().apply { moveTo(x, at.exactCenterY()); lineTo(x + (if (right) -160 else 160) * dp, at.exactCenterY()) }
      if (!service.dispatchGesture(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, 190)).build(), null, null)) return false
      // By its words where the bar has any for the service, by its sign otherwise.
      val end = SystemClock.uptimeMillis() + 2000
      var seen: Pair<Float, Float>? = null
      while (SystemClock.uptimeMillis() < end) {
        if (until(if (seen == null) 420 else 120) { entry() != null }) {
          // It is still sliding in.
          SystemClock.sleep(260)
          return entry()?.let { press(service, it) } == true
        }
        val now = if (seeks) look(service)?.sign(right) else null
        val last = seen
        // Twice at the same place: it has arrived.
        if (now != null && last != null && abs(now.first - last.first) < 3 && abs(now.second - last.second) < 3) {
          Log.w(TAG, "recorder: its sign in the side bar is seen at ${now.first.toInt()}, ${now.second.toInt()}")
          return tap(service, now.first * dp, now.second * dp)
        }
        seen = now
      }
      // Out, but without the recorder in it: put away again.
      if (isOut()) {
        service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
        return false
      }
    }
    return false
  }

  /** Its card, called up from the side bar, and what is [wanted] pressed on it. */
  private fun bySideBarCard(service: AccessibilityService, app: String, began: Long, wanted: Regex, runs: () -> Boolean): Boolean =
    // Not while the film may be on its way already: its sign would start a new one.
    oplus(app) && runs() && bySideBar(service) && (until(1100) { !runs() || onCard(service, app, began, wanted) } || onItsPlace(service, app, wanted, called = true))

  /** What has worked on this phone is tried first the next time. */
  private fun way(context: Context) = context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private const val WAY = "recorderStart"
  /** The side bar has stopped it before: then nothing else is waited for. */
  private const val STOPPED = "recorderStop"

  /** Its switch in the quick settings. True as soon as [met]; [meanwhile] is done until then. */
  private fun byTile(service: AccessibilityService, screen: Window?, meanwhile: () -> Unit = {}, met: () -> Boolean): Boolean {
    val pressed = java.util.concurrent.atomic.AtomicReference<Boolean?>(null)
    main.post { QuickTap.press(service, "record", screen) { pressed.set(it) } }
    var since = 0L
    val end = SystemClock.uptimeMillis() + 14_000
    while (SystemClock.uptimeMillis() < end) {
      if (runCatching(met).getOrDefault(false)) return true
      val now = SystemClock.uptimeMillis()
      when (pressed.get()) {
        false -> return false
        true -> if (since == 0L) since = now else if (now - since > 4000) return false
        null -> {}
      }
      runCatching(meanwhile)
      SystemClock.sleep(90)
    }
    return false
  }

  private fun oplus(app: String) = app.startsWith("com.oplus.") || app.startsWith("com.coloros.")

  /** ColorOS's recorder ends the film and saves it when it hears this (known from version 17; no other recorder minds it). */
  private fun byMessage(service: AccessibilityService, app: String): Boolean = oplus(app) && runCatching {
    service.sendBroadcast(Intent("$app.ACTION_STOP_SCREEN_RECORDING").setPackage(app).addFlags(Intent.FLAG_RECEIVER_FOREGROUND))
  }.isSuccess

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
          onCard(service, app, began, wanted) || calledUp(service, app, n, began, wanted) || bySideBarCard(service, app, began, wanted) { going(service) != null }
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
    val now = going(service)
    if (now == null) start(service, screen) else {
      val began = if (now.notification.`when` > 0) SystemClock.elapsedRealtime() + now.notification.`when` - System.currentTimeMillis() else 0L
      stop(service, now.packageName, now.notification, began, { runs(now) }) { OwnScreens.strip?.reread() }
    }
    return "ok"
  }

  fun runs(sbn: StatusBarNotification) =
    runCatching { NotificationCenterService.instance?.activeNotifications?.any { it.key == sbn.key && it.isOngoing } }.getOrNull() == true

  private fun start(service: AccessibilityService, screen: Window?) {
    if (busy) return
    busy = true
    worker.execute {
      fun runs() = going(service) != null
      // Where it asks for one more press first, that is given: once.
      var asked = false
      fun begin() {
        if (asked) return
        val button = service.windows.filter { it.type != AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY }
          .mapNotNull { it.root }.filter { it.packageName?.let(ITS_OWN::containsMatchIn) == true }
          .firstNotNullOfOrNull { root -> listOf("start", "begin", "record").firstNotNullOfOrNull { word -> root.findAccessibilityNodeInfosByText(word)?.firstOrNull { it.isVisibleToUser && STARTS.containsMatchIn(words(it)) } } } ?: return
        asked = press(service, button)
      }
      fun side() = bySideBar(service) && until(4000) { runs() || run { begin(); false } }
      fun tile() = byTile(service, screen, ::begin, ::runs)
      // What has worked here before comes first; on ColorOS its switch never did (the owner's films).
      val best = way(service).getString(WAY, null) ?: if (hasBar(service)) "side bar" else "quick settings"
      val ways = listOf("side bar" to ::side, "quick settings" to ::tile).let { if (best == "side bar") it else it.reversed() }
      val how = runCatching { ways.firstOrNull { it.second() } }.getOrNull()?.first
      Log.w(TAG, "recorder: ${how?.let { "started by the $it" } ?: "did not start"}")
      if (how != null) way(service).edit().putString(WAY, how).apply() else {
        report(service, "")
        AppWindows.tell(service, "Your phone’s recorder didn’t start. Please add “Screen recording” to the phone’s quick settings or its side bar")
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
      val known = way(service).getString(STOPPED, null) != null
      fun side() = (bySideBarCard(service, app, began, STOPS, runs) && over(6000)).also { if (it) way(service).edit().putString(STOPPED, "side bar").apply() }
      val way = runCatching {
        when {
          byNotification(n, STOPS) && gone() -> "its notification"
          known && side() -> "its card from the side bar"
          byMessage(service, app) && over(1500) -> "its message"
          onToolbar(service, app, STOPS) && gone() -> "its toolbar"
          onCard(service, app, began, STOPS) && over() -> "its card"
          !runs() -> "itself"
          calledUp(service, app, n, began, STOPS) && over() -> "its card, called up"
          !known && side() -> "its card from the side bar"
          // Its switch in the phone's quick settings: never while the film may be on its way already, it would start a new one.
          over(5000 - (SystemClock.uptimeMillis() - pressed)) -> "itself, late"
          else -> {
            report(service, app)
            // There it may only call up its card.
            var card = false
            if (byTile(service, null, { if (!card) card = onCard(service, app, began, STOPS) }) { !runs() }) "the quick settings" else null
          }
        }
      }.getOrNull()
      Log.w(TAG, "recorder: ${way?.let { "stopped by $it" } ?: "still runs"}")
      busy = false
      stopping = false
      if (way == null) {
        report(service, app)
        AppWindows.tell(service, "Your phone’s recorder didn’t stop. Please use its own button")
      }
      main.post(changed)
    }
  }
}
