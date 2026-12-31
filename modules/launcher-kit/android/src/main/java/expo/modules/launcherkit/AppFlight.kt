package expo.modules.launcherkit

import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.accessibility.AccessibilityWindowInfo

/**
 * Any app with something running in the black pill goes into it as it is left, and comes out of its bar as that is tapped: a call
 * of another app, music, a timer, the way somewhere, an order, a recorder (the owner's yes to the preview, 31 Dec: "Same like you
 * should implement other apps"). The movement is that of the call screen (CallFlight, Island); what differs is here. An app that
 * has nothing in the pill closes and opens as ever. `appFlight` in the tuning switches it off.
 *
 * The way in begins with the finger at the foot of the app, as [RecentApps] follows it: from there the card is handed over to the
 * pill. Left with the phone's own button, or with recent apps left to the phone, the app goes as the phone has it.
 */
internal object AppFlight {
  private const val TAG = "PhoneThemes"
  /** How long an app is waited for. */
  private const val MOST_MS = 1800L
  private const val DARK = 0xFF1C1C1F.toInt()

  private val main = Handler(Looper.getMainLooper())

  fun may(own: LockScreenService) =
    Build.VERSION.SDK_INT >= 26 && RecentList.tune(own).optBoolean("appFlight", true)

  /** Whether this thing that runs belongs to that app (or to that copy of it), so that the app can go into it. */
  fun belongs(a: Act, name: String): Boolean {
    if (a.alarm || a.kind == "battery" || a.open == null || name.isEmpty() || OwnApps.isOne(name)) return false
    val app = Copies.packageOf(name)
    // The launcher's own recording: a tap on that opens nothing.
    if (app == LockScreenService.instance?.packageName) return false
    return a.app == name || Copies.packageOf(a.app) == app && (!Copies.isOne(a.app) && !Copies.isOne(name) || !Copies.has(app))
  }

  /** [picture]: the app as it is on the screen, or nothing where that is not known or not to be shown. */
  fun page(a: Act, name: String, picture: android.graphics.Bitmap?) =
    Island.Page(picture, a.icon, null, (OwnScreens.strip?.colourOf(name) ?: DARK) or Color.BLACK)

  /** Whether a tap on this one brings another app to the front, out of the pill. [front]: what is there now. */
  fun opens(a: Act, front: String?): Boolean {
    val own = LockScreenService.instance ?: return false
    return may(own) && a.leads && a.app != front && belongs(a, a.app)
  }

  /** As the app looked last: the way it opens from the home screen, too. */
  fun pageOf(a: Act): Island.Page {
    val own = LockScreenService.instance
    return page(a, a.app, own?.let { if (RecentList.isHidden(it, a.app)) null else RecentList.one(it, a.app)?.face })
  }

  /** The app was asked for: the pill fills the screen until that one is there. */
  fun awaited(name: String) {
    val own = LockScreenService.instance ?: return
    val app = Copies.packageOf(name)
    val tune = RecentList.tune(own)
    val slow = tune.optDouble("patience", 1.0)
    val from = SystemClock.uptimeMillis()
    var came = 0L
    fun look() {
      val now = SystemClock.uptimeMillis()
      if (came == 0L && OwnScreens.front == null && OwnScreens.strip?.inFront == app) came = now
      // Its first picture is on the screen a moment after its word, and after Android has moved it there.
      val there = came != 0L && now - came >= 90 && now - from >= tune.optLong("stays", 320L) * slow
      if (there || now - from > MOST_MS * slow) {
        if (!there) Log.w(TAG, "Pill: $app did not come in time")
        OwnScreens.strip?.clears()
      } else main.postDelayed(::look, 24)
    }
    look()
  }

  /** The keyboard, or something else over the app, would be left standing: then it is not taken by itself. */
  fun free(own: LockScreenService) =
    runCatching { own.windows.none { it.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD } }.getOrDefault(true)
}
