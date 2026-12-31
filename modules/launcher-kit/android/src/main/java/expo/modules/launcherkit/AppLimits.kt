package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import org.json.JSONObject
import java.util.concurrent.Executors

/** What is left of an app's time today. Nothing of Android in here. */
internal object LimitRule {
  const val FREE = -1

  /** In milliseconds, 0 for none, or null without a limit. [more]: the minutes that were added today, or [FREE]. */
  fun left(minutes: Int, more: Int, used: Long): Long? = if (minutes <= 0 || more == FREE) null else ((minutes + more) * 60_000L - used).coerceAtLeast(0)
}

/**
 * A limit for an app of the person's own choosing: so many minutes a day. When they are over a page lies over the app, with a way to
 * go on all the same. "appLimits" is {package: minutes}; "appLimitsMore" what was added today.
 */
class AppLimits(private val service: LockScreenService) {
  private val prefs = service.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private val main = Handler(Looper.getMainLooper())
  private val worker = Executors.newSingleThreadExecutor()
  private var app: String? = null
  private var page: View? = null
  private var warned: String? = null

  private fun json(key: String) = runCatching { JSONObject(prefs.getString(key, null) ?: "") }.getOrNull()
  private fun limits() = json("setting:appLimits")?.takeIf { it.length() > 0 }
  private fun day() = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
  private fun more(of: String) = json("setting:appLimitsMore")?.takeIf { it.optString("day") == day() }?.optInt(of) ?: 0
  private fun add(of: String, minutes: Int) {
    val now = json("setting:appLimitsMore")?.takeIf { it.optString("day") == day() } ?: JSONObject().put("day", day())
    prefs.edit().putString("setting:appLimitsMore", now.put(of, if (minutes == LimitRule.FREE) minutes else now.optInt(of) + minutes).toString()).apply()
  }

  private val again = Runnable { look() }

  /** Which app is in front, as its screens tell. A menu, the keyboard or Android's own panel is no other app. */
  fun onEvent(event: AccessibilityEvent) {
    val from = event.packageName?.toString() ?: return
    val name = event.className?.toString() ?: return
    if (from == "com.android.systemui" || from == "android") return
    if (runCatching { service.packageManager.getActivityInfo(ComponentName(from, name), PackageManager.MATCH_DISABLED_COMPONENTS) }.isSuccess) front(from.takeIf { it != service.packageName })
  }

  /** [name] is in front now; null for nothing that counts (the home screen, a dark screen). */
  fun front(name: String?) {
    if (name == app) return
    app = name
    main.removeCallbacks(again)
    remove()
    if (name != null && limits()?.optInt(name) ?: 0 > 0) look()
  }

  /** Changed in Settings. */
  fun changed() { main.removeCallbacks(again); remove(); if (app != null) look() }

  private fun look() {
    val of = app ?: return
    val minutes = limits()?.optInt(of) ?: 0
    if (minutes <= 0 || !RecentsOverride.hasUsageAccess(service)) return
    worker.execute {
      val left = runCatching { LimitRule.left(minutes, more(of), ScreenTime.today(service, of)) }.onFailure { Log.w(TAG, "limits: ${it.javaClass.simpleName}") }.getOrNull() ?: return@execute
      main.post {
        if (app != of) return@post
        main.removeCallbacks(again)
        when {
          left <= 0 -> if (LockScreenActivity.inCall(service)) main.postDelayed(again, 60_000) else show(of, minutes)
          else -> {
            if (left <= SOON_MS && warned != of + day() && minutes * 60_000L > 2 * SOON_MS) {
              warned = of + day()
              Toast.makeText(service, "${Math.max(1, Math.round(left / 60_000f))} minutes left for ${name(of)} today", Toast.LENGTH_LONG).show()
            }
            main.postDelayed(again, if (left > SOON_MS) minOf(left - SOON_MS, 600_000L) + 500 else left + 500)
          }
        }
      }
    }
  }

  private fun name(of: String) = runCatching { service.packageManager.run { getApplicationLabel(getApplicationInfo(of, 0)).toString() } }.getOrDefault("this app")

  private fun show(of: String, minutes: Int) {
    if (page != null) return
    val made = view(service, name(of), runCatching { service.packageManager.getApplicationIcon(of) }.getOrNull(), minutes) { what ->
      when (what) {
        MORE -> { add(of, 15); remove(); main.postDelayed(again, 1000) }
        FREE -> { add(of, LimitRule.FREE); remove() }
        else -> service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)
      }
    }
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT,
    )
    params.title = "PhoneThemesLimit"
    if (Build.VERSION.SDK_INT >= 30) { params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS; params.fitInsetsTypes = 0 }
    runCatching {
      windows().addView(made, params)
      page = made
      OwnScreens.strip?.over()
      ExtraDim.over()
      made.alpha = 0f
      made.animate().alpha(1f).setDuration(220)
    }.onFailure { Log.w(TAG, "limits: not shown (${it.javaClass.simpleName})") }
  }

  private fun remove() { page?.let { p -> page = null; runCatching { windows().removeViewImmediate(p) } } }
  private fun windows() = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager

  fun stop() { main.removeCallbacks(again); remove(); worker.shutdown() }

  companion object {
    private const val TAG = "PhoneThemes"
    private const val SOON_MS = 5 * 60_000L
    const val MORE = 1
    const val FREE = 2
    const val CLOSE = 3

    fun long(minutes: Int) = when { minutes < 60 -> "$minutes minutes"; minutes % 60 == 0 -> if (minutes == 60) "1 hour" else "${minutes / 60} hours"; else -> "${minutes / 60} h ${minutes % 60} min" }

    fun view(context: Context, name: String, icon: android.graphics.drawable.Drawable?, minutes: Int, tapped: (Int) -> Unit): View {
      val dp = context.resources.displayMetrics.density
      fun px(n: Float) = (n * dp).toInt()
      fun words(text: String, size: Float, colour: Int, bold: Boolean = false) = TextView(context).apply { this.text = text; textSize = size; setTextColor(colour); gravity = Gravity.CENTER; typeface = Typeface.create(if (bold) "sans-serif-medium" else "sans-serif", Typeface.NORMAL) }
      fun button(text: String, ground: Int, ink: Int, what: Int) = words(text, 17f, ink, true).apply { background = GradientDrawable().apply { setColor(ground); cornerRadius = 27 * dp }; minHeight = px(54f); setPadding(px(20f), px(6f), px(20f), px(6f)); isClickable = true; setOnClickListener { tapped(what) } }
      return LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER
        setBackgroundColor(Color.rgb(17, 16, 22))
        setPadding(px(32f), px(48f), px(32f), px(36f))
        isClickable = true
        val wide = LinearLayout.LayoutParams(px(296f), ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = px(12f) }
        if (icon != null) addView(ImageView(context).apply { setImageDrawable(icon) }, LinearLayout.LayoutParams(px(72f), px(72f)))
        addView(words("Time is up", 30f, Color.WHITE, true), LinearLayout.LayoutParams(wide).apply { topMargin = px(20f) })
        addView(words("${long(minutes)} of $name today, as you wished.", 17f, Color.rgb(170, 168, 180)), LinearLayout.LayoutParams(wide).apply { topMargin = px(8f); bottomMargin = px(26f) })
        addView(button("Close $name", Color.WHITE, Color.rgb(17, 16, 22), CLOSE), wide)
        addView(button("15 more minutes", Color.rgb(44, 43, 52), Color.WHITE, MORE), LinearLayout.LayoutParams(wide))
        addView(button("No limit today", Color.TRANSPARENT, Color.rgb(120, 180, 255), FREE), LinearLayout.LayoutParams(wide))
      }
    }
  }
}
