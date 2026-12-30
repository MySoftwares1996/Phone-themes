package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.app.Notification
import android.app.PendingIntent
import android.graphics.Path
import android.graphics.Rect
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import java.util.concurrent.Executors

/**
 * Pause and Stop for the phone's own screen recorder, from the pill's card. That recorder gives its notification no buttons
 * and tells nobody how it is: its own small toolbar on the screen has them, and they are pressed there. Each way is tried
 * until one has really worked; a recording that is stopped takes its notification away.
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

  /** Its notification has gone: the next recording starts anew. */
  fun ended() {
    paused = false
    lost = 0L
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
    if (at.isEmpty) return false
    val path = Path().apply { moveTo(at.exactCenterX(), at.exactCenterY()) }
    return service.dispatchGesture(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, 60)).build(), null, null)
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

  /** [changed]: the card is to be drawn anew. */
  fun pause(service: AccessibilityService, app: String, n: Notification, changed: () -> Unit) {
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
          if (on) find(service, app, GOES_ON) != null else onToolbar(service, app, PAUSES)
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

  /** [runs]: whether its notification is still there. Stopped, it saves the film by itself. */
  fun stop(service: AccessibilityService, app: String, n: Notification, runs: () -> Boolean) {
    if (busy) return
    busy = true
    main.post { OwnScreens.strip?.fold() }
    worker.execute {
      // The film is written to the end first: with its toolbar gone it has heard, however long that takes.
      fun gone() = until(5000) { !runs() || nodes(service, app).none { its(it, app) } && find(service, app, STOPS) == null }
      val way = runCatching {
        when {
          byNotification(n, STOPS) && gone() -> "its notification"
          onToolbar(service, app, STOPS) && gone() -> "its toolbar"
          !runs() -> "itself"
          else -> {
            report(service, app)
            // Its switch in the phone's quick settings: never while the film may be on its way already, it would start a new one.
            main.post { QuickTap.press(service, "record", null) }
            if (until(6000) { !runs() }) "the quick settings" else null
          }
        }
      }.getOrNull()
      Log.w(TAG, "recorder: ${way?.let { "stopped by $it" } ?: "still runs"}")
      busy = false
      if (way == null) AppWindows.tell(service, "Your phone’s recorder didn’t stop. Please use its own button")
    }
  }
}
