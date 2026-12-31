package expo.modules.launcherkit

import android.app.Activity
import android.app.ActivityOptions
import android.content.Context
import android.content.Intent
import android.content.pm.LauncherApps
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.os.UserHandle
import android.view.MotionEvent
import android.util.Log
import android.view.View
import org.json.JSONObject
import kotlin.math.roundToInt

/** Opens an app out of the icon that was touched: its window grows from there, as on an iPhone, and does not just appear. */
object Launching {
  /** The launcher's own phone app, by the name it has in JavaScript (src/recents.ts). */
  private const val OWN_PHONE = "launcherkit.dialer"
  /** An icon's size in dp, where only the finger's place is known. */
  private const val ICON = 60f
  /** The room beside a card, in dp. */
  private const val SIDE = 12f
  /** A touch longer ago than this (ms) has nothing to do with the app that opens now. A busy phone answers late. */
  private const val JUST_NOW = 5000L

  private val main = Handler(Looper.getMainLooper())

  @Volatile private var x = 0f
  @Volatile private var y = 0f
  @Volatile private var at = 0L

  /** Where a finger came down on one of the launcher's own screens. */
  fun touched(event: MotionEvent) {
    if (event.actionMasked != MotionEvent.ACTION_DOWN) return
    x = event.rawX
    y = event.rawY
    at = SystemClock.uptimeMillis()
  }

  /** [place]: left, top, width and height in dp on the screen; nothing when only the finger is to go by. */
  private fun from(page: View, place: List<Double>): Rect? {
    val density = page.resources.displayMetrics.density
    val finger = if (SystemClock.uptimeMillis() - at > JUST_NOW) null else {
      val corner = IntArray(2).also { page.getLocationOnScreen(it) }
      val (across, down, half) = Triple(x.roundToInt() - corner[0], y.roundToInt() - corner[1], (ICON * density / 2).roundToInt())
      Rect(across - half, down - half, across + half, down + half)
    }
    val icon = if (place.size == 4 && place[2] > 0 && place[3] > 0) {
      val (left, top, wide, tall) = place.map { (it * density).roundToInt() }
      Rect(left, top, left + wide, top + tall)
    } else null
    // Told wrong (the page was still moving), it lies nowhere near the finger: then the finger is right.
    val best = if (icon != null && (finger == null || Rect.intersects(icon, finger))) icon else finger
    return best?.takeIf { it.intersect(0, 0, page.width, page.height) }
  }

  private fun how(page: View, icon: Rect, way: String): ActivityOptions? = runCatching {
    if (way == "reveal") ActivityOptions.makeClipRevealAnimation(page, icon.left, icon.top, icon.width(), icon.height())
    else ActivityOptions.makeScaleUpAnimation(page, icon.left, icon.top, icon.width(), icon.height())
  }.getOrNull()

  /** All of the screen from its first moment, only coming up out of nothing: Android asks no more than this of another app's page. */
  fun whole(page: View) = ActivityOptions.makeScaleUpAnimation(page, 0, 0, page.width, page.height)

  /**
   * How anything else opened from a centre comes: out of where the finger was, over the page. Without this Android lets a
   * see-through page, which the centres are, fall off the screen as something else comes. [card]: out of a whole card, not
   * out of an icon. Null anywhere else, and where the phone's own way is chosen.
   */
  fun soft(card: Boolean = false): ActivityOptions? {
    val screen = OwnScreens.front as? PanelActivity ?: return null
    val page = screen.window?.peekDecorView() ?: return null
    val way = runCatching {
      JSONObject(screen.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE).getString("setting:launcherSettings", null) ?: "{}").optString("appsOpen", "icon")
    }.getOrDefault("icon")
    if (way == "phone") return null
    val place = from(page, emptyList()) ?: return null
    if (card) (SIDE * page.resources.displayMetrics.density).roundToInt().let { place.set(it, place.top, page.width - it, place.bottom) }
    return how(page, place, way)
  }

  /**
   * [user]: another profile's, for a cloned or a work app. False when there is no such app. JavaScript asks on a thread of
   * its own; windows belong to the main one (made on another, Android ended the app as they moved).
   */
  fun open(context: Context, screen: Activity?, name: String, user: UserHandle?, place: List<Double>, way: String): Boolean {
    if (!there(context, name, user)) return false
    main.post {
      runCatching { if (!bring(context, screen, name, user, place, way)) Log.w("PhoneThemes", "opening: nothing came") }
        .onFailure { Log.w("PhoneThemes", "opening: ${it.javaClass.simpleName}") }
    }
    return true
  }

  private fun there(context: Context, name: String, user: UserHandle?): Boolean = when {
    user != null -> runCatching { context.getSystemService(LauncherApps::class.java).getActivityList(name, user).isNotEmpty() }.getOrDefault(false)
    name == OWN_PHONE -> true
    else -> context.packageManager.getLaunchIntentForPackage(name) != null
  }

  private fun bring(context: Context, screen: Activity?, name: String, user: UserHandle?, place: List<Double>, way: String): Boolean {
    val page = screen?.window?.peekDecorView()
    val icon = page?.let { from(it, place) }
    if (way == "icon" && screen != null && icon != null && OwnScreens.front === screen && screen.javaClass.simpleName == "MainActivity") {
      // Its place on the page is its place on the screen: that page reaches from edge to edge.
      RecentApps.grow(screen, Copies.idOf(context, name, user), name == OWN_PHONE, icon) {
        start(context, screen, name, user, icon, whole(page).toBundle())
      }?.let { return it }
    }
    return start(context, screen, name, user, icon, if (page != null && icon != null) how(page, icon, way)?.toBundle() else null)
  }

  private fun start(context: Context, screen: Activity?, name: String, user: UserHandle?, icon: Rect?, options: android.os.Bundle?): Boolean {
    if (name != OWN_PHONE) OwnScreens.strip?.opens(name)
    Copies.opens(Copies.idOf(context, name, user))
    if (user != null) {
      val apps = context.getSystemService(LauncherApps::class.java)
      val first = apps.getActivityList(name, user).firstOrNull() ?: return false
      apps.startMainActivity(first.componentName, user, icon, options)
      return true
    }
    val intent = if (name == OWN_PHONE) Intent().setClassName(context, "com.mysoftwares.dialer.DialerActivity")
    else context.packageManager.getLaunchIntentForPackage(name) ?: return false
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
    intent.sourceBounds = icon
    (screen ?: context).startActivity(intent, options)
    return true
  }

  /** The highest speed this screen has at the size it runs in, in pictures a second; 0 when it does not say. */
  fun most(screen: Activity): Float {
    if (Build.VERSION.SDK_INT < 30) return 0f
    val display = screen.display ?: return 0f
    val now = display.mode
    return display.supportedModes.filter { it.physicalWidth == now.physicalWidth && it.physicalHeight == now.physicalHeight }.maxOfOrNull { it.refreshRate } ?: 0f
  }
}
