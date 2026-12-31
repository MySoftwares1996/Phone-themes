package expo.modules.launcherkit

import android.app.AppOpsManager
import android.app.KeyguardManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.util.Log
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import java.io.InputStream
import java.util.concurrent.Executors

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
  private val lift = Runnable { remove() }
  private const val FADE_MS = 180L

  /** The built-in Dialer is an app of its own to the person, but part of this package: listed under this name. */
  const val DIALER = "launcherkit.dialer"
  const val DIALER_ACTIVITY = "com.mysoftwares.dialer.DialerActivity"

  private fun prefs(context: Context) = context.getSharedPreferences("launcherkit_recents", Context.MODE_PRIVATE)
  fun set(context: Context, on: Boolean) {
    prefs(context).edit().putBoolean("on", on).apply()
    ready(context)
  }
  fun isOn(context: Context) = prefs(context).getBoolean("on", false)

  /** The wallpaper colours, top to bottom, for the moment before its picture is read. */
  fun setColors(context: Context, colors: List<String>) =
    prefs(context).edit().putString("colors", colors.joinToString(",")).apply()

  /** At least two of them. */
  fun colours(context: Context): IntArray {
    val all = prefs(context).getString("colors", null)?.split(",")?.mapNotNull { runCatching { Color.parseColor(it) }.getOrNull() }.orEmpty()
    return when (all.size) {
      0 -> intArrayOf(Color.BLACK, Color.BLACK)
      1 -> intArrayOf(all[0], all[0])
      else -> all.toIntArray()
    }
  }

  // ---- The home screen's background, so that the cover looks like the screen that follows it ----

  /** One picture on the screen: where it comes from, and its place in pixels (none: it fills the screen). */
  private class Layer(val from: String, val at: Rect?)

  private var ground: Bitmap? = null
  private var groundOf: String? = null
  /** The same, small and quite soft: what the launcher's own cards lie on. */
  private var softly: Bitmap? = null

  fun softGround(context: Context): Bitmap? {
    if (softly == null) ready(context)
    return softly
  }
  private val worker by lazy { Executors.newSingleThreadExecutor() }

  /**
   * What lies behind the home screen, one picture over the other: "address|left|top|width|height" in dp each, only an
   * address for one that fills the screen. [dark]: how much of black is laid over them. Read ahead, away from the main thread.
   */
  fun setPicture(context: Context, layers: List<String>, dark: Double) {
    prefs(context).edit().putString("picture", (listOf(dark.toString()) + layers).joinToString("\n")).apply()
    ready(context)
  }

  /** Reads the picture if there is another one to read. */
  fun ready(context: Context) {
    val of = prefs(context).getString("picture", null) ?: return
    if (of == groundOf) return
    groundOf = of
    worker.execute {
      val made = runCatching { drawn(context, of.lines(), 2) }.onFailure { Log.w("PhoneThemes", "recents: no picture (${it.javaClass.simpleName})") }.getOrNull()
      val small = made?.let { runCatching { softened(it, 8, 5) }.getOrNull() }
      // The large one is only for a list that is drawn in JavaScript.
      val large = made?.takeUnless { RecentApps.works(context) }
      main.post {
        if (groundOf != of) return@post
        ground = large
        softly = small
        // Not to be read just now: the next time it is wanted it is tried again.
        if (made == null) groundOf = null
      }
    }
  }

  /** [part] 2: at half size, which is enough for a moment and takes little memory. 1: as large as the screen. */
  internal fun drawn(context: Context, lines: List<String>, part: Int): Bitmap? {
    val metrics = context.resources.displayMetrics
    val screen = context.getSystemService(WindowManager::class.java).let {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) it.maximumWindowMetrics.bounds else Rect(0, 0, metrics.widthPixels, metrics.heightPixels)
    }
    val d = metrics.density
    val layers = lines.drop(1).filter { it.isNotEmpty() }.map { line ->
      val parts = line.split("|")
      val n = parts.drop(1).mapNotNull { it.toFloatOrNull() }
      Layer(parts[0], if (n.size < 4) null else Rect((n[0] * d).toInt(), (n[1] * d).toInt(), ((n[0] + n[2]) * d).toInt(), ((n[1] + n[3]) * d).toInt()))
    }
    if (layers.isEmpty()) return null
    val made = Bitmap.createBitmap(screen.width() / part, screen.height() / part, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(made)
    canvas.scale(1f / part, 1f / part)
    val paint = Paint(Paint.FILTER_BITMAP_FLAG)
    for (layer in layers) {
      val half = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      open(context, layer.from)?.use { BitmapFactory.decodeStream(it, null, half) }
      if (half.outWidth <= 0) return null
      half.inJustDecodeBounds = false
      half.inScaled = false
      half.inSampleSize = 1
      while (half.outWidth / (half.inSampleSize * 2) >= made.width) half.inSampleSize *= 2
      val picture = open(context, layer.from)?.use { BitmapFactory.decodeStream(it, null, half) } ?: return null
      val at = layer.at ?: run {
        val k = maxOf(screen.width() / picture.width.toFloat(), screen.height() / picture.height.toFloat())
        val w = (picture.width * k).toInt()
        val h = (picture.height * k).toInt()
        Rect((screen.width() - w) / 2, (screen.height() - h) / 2, (screen.width() + w) / 2, (screen.height() + h) / 2)
      }
      canvas.drawBitmap(picture, null, at, paint)
      picture.recycle()
    }
    canvas.drawColor(Color.argb((255 * (lines[0].toFloatOrNull() ?: 0f)).toInt().coerceIn(0, 255), 0, 0, 0))
    if (part == 1) return made
    // Its light words and cards come over it: colours enough at half the memory.
    return made.copy(Bitmap.Config.RGB_565, false) ?: made
  }

  /** The app's pictures lie in the APK under a name, or as files of an air update. */
  private fun open(context: Context, from: String): InputStream? {
    if (from.contains(':')) return context.contentResolver.openInputStream(Uri.parse(from))
    val id = context.resources.getIdentifier(from, "drawable", context.packageName).takeIf { it != 0 }
      ?: context.resources.getIdentifier(from, "raw", context.packageName)
    return if (id == 0) null else context.resources.openRawResource(id)
  }

  /**
   * Hides the phone's screen, and the home screen on the way, until the launcher's own recent apps are drawn. It
   * takes no touches, and goes by itself after a moment in case the launcher never says so.
   */
  private fun cover(service: Context) {
    remove()
    runCatching {
      val view = View(service)
      val picture = ground
      if (picture != null) {
        view.background = BitmapDrawable(service.resources, picture).apply { isFilterBitmap = true }
      } else {
        view.background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, colours(service))
        ready(service)
      }
      val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
          WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
        // Not solid: it fades as the launcher's own list has come under it.
        PixelFormat.TRANSLUCENT
      )
      params.windowAnimations = 0
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
      }
      val windows = service.getSystemService(WindowManager::class.java) ?: return
      windows.addView(view, params)
      cover = windows to view
      ExtraDim.over()
      OwnScreens.strip?.curtain(true)
      main.postDelayed(lift, 1200)
    }
  }

  /** The list is drawn: the cover goes softly. Safe to call from any thread. */
  fun uncover() {
    main.post {
      val view = cover?.second ?: return@post
      main.removeCallbacks(lift)
      view.animate().alpha(0f).setDuration(FADE_MS).withEndAction { if (cover?.second === view) remove() }
      // Should the fade never end (animations are off with the screen), it is taken away all the same.
      main.postDelayed(lift, FADE_MS * 4)
    }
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

  private const val DAY = 24 * 60 * 60 * 1000L
  /** When each app was last in front, and up to when that was asked for: a whole day of it takes a phone a while. */
  private val seen = HashMap<String, Long>()
  private var seenUpTo = 0L
  /** The pages that are in front now ("app/page"), each with the time it came. */
  private val open = HashMap<String, Long>()
  /** When each second copy of an app was last in front (Copies.kt): Android tells only of the person's own apps. */
  private var copies: HashMap<String, Long>? = null
  private const val COPIES = "copiesUsed"
  private fun kept(context: Context) = context.getSharedPreferences("launcherkit_recents", Context.MODE_PRIVATE)

  private fun copies(context: Context): HashMap<String, Long> = copies ?: HashMap<String, Long>().also { all ->
    runCatching { org.json.JSONObject(kept(context).getString(COPIES, null) ?: "{}").let { o -> o.keys().forEach { all[it] = o.getLong(it) } } }
    copies = all
  }

  /** A second copy is in front. */
  @Synchronized
  fun used(context: Context, id: String) {
    val now = System.currentTimeMillis()
    val all = copies(context)
    if (now - (all[id] ?: 0L) in 0..2000) return
    all.values.removeAll { it < now - DAY }
    all[id] = now
    kept(context).edit().putString(COPIES, org.json.JSONObject(all as Map<*, *>).toString()).apply()
  }

  /**
   * Since when a page of the person's own app [name] is in front; 0 when none of any of their own apps is, -1 when it is
   * another one, and null where Android does not say. Away from the main thread.
   */
  @Synchronized
  fun inFrontSince(context: Context, name: String): Long? {
    if (!looks(context)) return null
    return open.filterKeys { it.substringBefore('/') == name }.values.maxOrNull() ?: if (open.isEmpty()) 0L else -1L
  }

  /** Apps shown on screen in the last day, newest first. */
  @Synchronized
  fun usedApps(context: Context): List<Map<String, Any>> {
    if (!looks(context)) return emptyList()
    val since = System.currentTimeMillis() - DAY
    // More than are shown: the phone's own screens and uninstalled apps among them are left out later.
    return (seen.entries.map { it.key to it.value } + copies(context).entries.filter { it.value > since }.map { it.key to it.value })
      .sortedByDescending { it.second }.take(80).map { mapOf("packageName" to it.first, "at" to it.second.toDouble()) }
  }

  /** Reads what is new. False where Android does not tell. */
  private fun looks(context: Context): Boolean {
    if (!hasUsageAccess(context)) return false
    val usage = context.getSystemService(UsageStatsManager::class.java) ?: return false
    val now = System.currentTimeMillis()
    // Only what is new since the last time; all of it again where the clock was set back.
    val from = if (seenUpTo in (now - DAY)..now) seenUpTo - 20_000 else (now - DAY).also { seen.clear(); open.clear() }
    val events = usage.queryEvents(from, now) ?: return false
    seenUpTo = now
    seen.values.removeAll { it < now - DAY }
    val event = UsageEvents.Event()
    while (events.getNextEvent(event)) {
      val page = "${event.packageName}/${event.className}"
      when (event.eventType) {
        // 1 is "came to the front" on every Android version, and 2 "went".
        1 -> open[page] = event.timeStamp
        2 -> open.remove(page)
        // Ended (24), of an app that broke down, say. Not that of an earlier one of the same kind.
        24 -> if (event.timeStamp - (open[page] ?: event.timeStamp) > 15_000) open.remove(page)
        // The phone was switched off, or on.
        26, 27 -> open.clear()
      }
      if (event.eventType != 1) continue
      val name = when {
        event.packageName != context.packageName -> event.packageName
        event.className == DIALER_ACTIVITY -> DIALER
        else -> continue
      }
      if (event.timeStamp > (seen[name] ?: 0L)) seen[name] = event.timeStamp
    }
    return true
  }

  fun onEvent(context: LockScreenService, event: AccessibilityEvent) {
    if (event.eventType == AccessibilityEvent.TYPE_WINDOWS_CHANGED) return RecentApps.windowCame(context, event)
    if (event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
    val from = event.packageName?.toString() ?: return
    if (from == context.packageName) return
    val window = event.className?.toString() ?: return
    // Phones name this window differently: the problem report shows what was seen, if it is not caught.
    // Under the launcher's own tag, which the report keeps apart from the phone's noise.
    if (from.contains("launcher") || from.contains("recents")) Log.w("PhoneThemes", "recents: window $from $window")
    if (!window.contains("recents", ignoreCase = true)) return RecentApps.window(from, context)
    PhoneList.name = from
    if (!isOn(context)) return
    if (context.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true) return
    if (RecentApps.phoneOpened(context)) return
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
