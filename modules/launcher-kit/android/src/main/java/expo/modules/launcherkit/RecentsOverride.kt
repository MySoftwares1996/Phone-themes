package expo.modules.launcherkit

import android.app.AppOpsManager
import android.app.KeyguardManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.util.Log
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent

/**
 * "Replace the phone's recent apps": Android lets no installed launcher be the recents screen, so the accessibility
 * service watches for the phone's own one opening and puts the launcher's in front of it. Needs "Usage access" too,
 * to list the apps used from anywhere.
 */
object RecentsOverride {
  const val EXTRA = "phonethemes.recents"
  private var last = 0L
  private var cover: Pair<WindowManager, View>? = null
  private val main = Handler(Looper.getMainLooper())
  private val lift = Runnable { uncover() }

  /** The built-in Dialer is an app of its own to the person, but part of this package: listed under this name. */
  const val DIALER = "launcherkit.dialer"
  const val DIALER_ACTIVITY = "com.mysoftwares.dialer.DialerActivity"

  private fun prefs(context: Context) = context.getSharedPreferences("launcherkit_recents", Context.MODE_PRIVATE)
  fun set(context: Context, on: Boolean) = prefs(context).edit().putBoolean("on", on).apply()
  private fun isOn(context: Context) = prefs(context).getBoolean("on", false)

  /** The wallpaper colours, top to bottom, so that the cover looks like the screen that follows it. */
  fun setColors(context: Context, colors: List<String>) =
    prefs(context).edit().putString("colors", colors.joinToString(",")).apply()

  /**
   * Hides the phone's screen, and the home screen on the way, until the launcher's own recent apps are drawn. It
   * takes no touches, and goes by itself after a moment in case the launcher never says so.
   */
  private fun cover(service: Context) {
    remove()
    runCatching {
      val colors = prefs(service).getString("colors", null)?.split(",")
        ?.mapNotNull { runCatching { Color.parseColor(it) }.getOrNull() }.orEmpty()
      val view = View(service)
      view.background = GradientDrawable(
        GradientDrawable.Orientation.TOP_BOTTOM,
        when (colors.size) {
          0 -> intArrayOf(Color.BLACK, Color.BLACK)
          1 -> intArrayOf(colors[0], colors[0])
          else -> colors.toIntArray()
        }
      )
      val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
          WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
        PixelFormat.OPAQUE
      )
      params.windowAnimations = 0
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
      }
      val windows = service.getSystemService(WindowManager::class.java) ?: return
      windows.addView(view, params)
      cover = windows to view
      OwnScreens.strip?.curtain(true)
      main.postDelayed(lift, 1200)
    }
  }

  /** Safe to call from any thread. */
  fun uncover() {
    main.post { remove() }
  }

  private fun remove() {
    main.removeCallbacks(lift)
    cover?.let { (windows, view) ->
      runCatching { windows.removeViewImmediate(view) }
      runCatching { OwnScreens.strip?.curtain(false) }
    }
    cover = null
  }

  fun hasUsageAccess(context: Context): Boolean {
    val ops = context.getSystemService(AppOpsManager::class.java) ?: return false
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    } else {
      @Suppress("DEPRECATION")
      ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  /** Apps shown on screen in the last day, newest first. */
  fun usedApps(context: Context): List<Map<String, Any>> {
    if (!hasUsageAccess(context)) return emptyList()
    val usage = context.getSystemService(UsageStatsManager::class.java) ?: return emptyList()
    val now = System.currentTimeMillis()
    val events = usage.queryEvents(now - 24 * 60 * 60 * 1000L, now) ?: return emptyList()
    val seen = HashMap<String, Long>()
    val event = UsageEvents.Event()
    while (events.getNextEvent(event)) {
      // 1 is "came to the front" on every Android version.
      if (event.eventType != 1) continue
      val name = when {
        event.packageName != context.packageName -> event.packageName
        event.className == DIALER_ACTIVITY -> DIALER
        else -> continue
      }
      seen[name] = event.timeStamp
    }
    // More than are shown: the phone's own screens and uninstalled apps among them are left out later.
    return seen.entries.sortedByDescending { it.value }.take(80)
      .map { mapOf("packageName" to it.key, "at" to it.value.toDouble()) }
  }

  fun onEvent(context: Context, event: AccessibilityEvent) {
    if (event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || !isOn(context)) return
    val from = event.packageName?.toString() ?: return
    if (from == context.packageName) return
    val window = event.className?.toString() ?: return
    // Phones name this window differently: the problem report shows what was seen, if it is not caught.
    // Under the launcher's own tag, which the report keeps apart from the phone's noise.
    if (from.contains("launcher") || from.contains("recents")) Log.w("PhoneThemes", "recents: window $from $window")
    if (!window.contains("recents", ignoreCase = true)) return
    if (context.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true) return
    if (!hasUsageAccess(context)) return
    val now = SystemClock.elapsedRealtime()
    if (now - last < 1000) return
    last = now
    cover(context)
    context.startActivity(
      Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setPackage(context.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION).putExtra(EXTRA, true)
    )
  }
}
