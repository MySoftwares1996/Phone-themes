package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Picture
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.max

/** One app on the list of recent apps. */
internal class Recent(val name: String, val label: String, val icon: Pic?, val face: Bitmap?, var locked: Boolean, var hidden: Boolean)

/**
 * What each app showed last, for its card: out of the pictures the status bar takes of the window in front anyway. Only in
 * memory, never on disk; none of a page that Android protects, and none of an app whose content is to be hidden.
 */
internal object AppPictures {
  /** Enough for a card, and for the moment it fills the screen until the app itself is there. */
  private const val WIDE = 640
  private const val MOST = 8
  /** The one before is good enough for this long (ms). */
  private const val GAP = 450L

  private val kept = object : LinkedHashMap<String, Bitmap>(16, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Bitmap>?) = size > MOST
  }
  private var last: Pair<String, Long>? = null

  @Synchronized fun of(name: String): Bitmap? = kept[name]
  /** When this app was pictured, if it was the last one that was. */
  @Synchronized fun at(name: String): Long = last?.takeIf { it.first == name && name in kept }?.second ?: 0L
  @Synchronized fun forget(name: String) { kept.remove(name) }
  @Synchronized fun put(name: String, picture: Bitmap) { kept[name] = picture }

  /** Memory is short: only the newest ones stay. */
  @Synchronized fun fewer(most: Int) {
    val old = kept.keys.toList().dropLast(most)
    old.forEach { kept.remove(it) }
  }

  /** Away from the main thread. [whole]: a window's picture as Android gives it, which is not kept itself: it is large. */
  fun keep(name: String, whole: Bitmap, at: Long) {
    synchronized(this) {
      if (last?.let { it.first == name && at - it.second < GAP } == true) return
      last = name to at
    }
    small(whole)?.let { put(name, it) }
  }

  /** The graphics chip makes it smaller: nothing is copied out and back. */
  private fun small(whole: Bitmap): Bitmap? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P || whole.width <= 0) return null
    val w = minOf(WIDE, whole.width)
    val h = (w.toLong() * whole.height / whole.width).toInt().coerceAtLeast(1)
    return runCatching {
      val drawing = Picture()
      drawing.beginRecording(w, h).drawBitmap(whole, null, Rect(0, 0, w, h), Paint(Paint.FILTER_BITMAP_FLAG))
      drawing.endRecording()
      Bitmap.createBitmap(drawing, w, h, Bitmap.Config.HARDWARE)
    }.getOrNull()
  }

  /** How large a copy of one of the launcher's own windows is to be. */
  fun size(wide: Int, tall: Int): Pair<Int, Int> = minOf(WIDE, wide).let { it to (it.toLong() * tall / wide.coerceAtLeast(1)).toInt().coerceAtLeast(1) }
}

/** A picture that fills a place with round corners, cut at the sides or the foot where the two are not of one shape. */
internal class Face(private val picture: Bitmap) {
  private val shader = BitmapShader(picture, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
  private val fits = Matrix()

  fun draw(canvas: Canvas, paint: Paint, at: RectF, corner: Float) {
    val scale = max(at.width() / picture.width, at.height() / picture.height)
    fits.setScale(scale, scale)
    fits.postTranslate(at.centerX() - picture.width * scale / 2, at.top)
    shader.setLocalMatrix(fits)
    paint.shader = shader
    canvas.drawRoundRect(at, corner, corner, paint)
    paint.shader = null
  }
}

/** The list of recent apps, with what the person did to it. The JavaScript side reads and writes the same (src/recents.ts). */
internal object RecentList {
  /** As many as a phone's own list keeps. */
  const val MOST = 20
  private const val FORGET_MS = 2 * 24 * 3600_000L
  /** OPPO, OnePlus and realme share one Android of their own (ColorOS): it keeps the finger at the foot, the side bar and the small windows to itself. */
  val OPPO = Regex("oppo|oplus|oneplus|realme", RegexOption.IGNORE_CASE).containsMatchIn(Build.MANUFACTURER + " " + Build.BRAND)

  private fun prefs(context: Context) = context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private fun text(context: Context, key: String) = prefs(context).getString("setting:$key", null)
  private fun write(context: Context, key: String, value: Any) = prefs(context).edit().putString("setting:$key", value.toString()).apply()
  private fun names(context: Context, key: String): List<String> = runCatching {
    JSONArray(text(context, key) ?: "[]").let { all -> List(all.length()) { all.optString(it) } }.filter { it.isNotEmpty() }
  }.getOrDefault(emptyList())

  /** What is chosen in the launcher's Settings. */
  fun options(context: Context): JSONObject = runCatching { JSONObject(text(context, "launcherSettings") ?: "{}") }.getOrDefault(JSONObject())
  /** What an air update may change about this list, without a new app. */
  fun tune(context: Context): JSONObject = runCatching { JSONObject(text(context, "recentsTune") ?: "{}") }.getOrDefault(JSONObject())

  /** Its name, icon and picture: kept, so that the list is there at once the next time. */
  private class Known(val label: String, val icon: Pic?, val version: Long)
  private val known = HashMap<String, Known?>()

  @Synchronized
  private fun known(context: Context, name: String): Known? {
    val pm = context.packageManager
    if (Copies.isOne(name)) return copy(context, name)
    val dialer = name == RecentsOverride.DIALER
    val version = runCatching { pm.getPackageInfo(if (dialer) context.packageName else name, 0).lastUpdateTime }.getOrNull() ?: return null
    known[name]?.let { if (it.version == version) return it }
    // The phone's own parts have no page to open.
    if (!dialer && pm.getLaunchIntentForPackage(name) == null) return null
    val label = runCatching {
      if (dialer) pm.getActivityInfo(ComponentName(context.packageName, RecentsOverride.DIALER_ACTIVITY), 0).loadLabel(pm).toString()
      else pm.getApplicationInfo(name, 0).loadLabel(pm).toString()
    }.getOrDefault(name)
    val px = (56 * context.resources.displayMetrics.density).toInt()
    return Known(label, AppIcons.of(context, name, px)?.let(::Pic), version).also { known[name] = it }
  }

  /** A second copy of an app: it stands in another profile of the phone. */
  private fun copy(context: Context, id: String): Known? {
    val page = Copies.page(context, id) ?: return null
    val version = runCatching { context.packageManager.getPackageInfo(Copies.packageOf(id), 0).lastUpdateTime }.getOrDefault(page.firstInstallTime)
    known[id]?.let { if (it.version == version) return it }
    val px = (56 * context.resources.displayMetrics.density).toInt()
    return Known(page.label.toString(), AppIcons.of(context, id, px)?.let(::Pic), version).also { known[id] = it }
  }

  /** Names of apps that hold this one and more ("YouTube Music" for "YouTube"). */
  @Synchronized
  fun longer(label: String): List<String> = known.values.mapNotNull { it?.label }.filter { it.length > label.length && it.contains(label, true) }

  /** Only this one, as it is to be drawn while it opens. */
  fun one(context: Context, name: String): Recent? {
    val hidden = isHidden(context, name)
    return known(context, name)?.let { Recent(name, it.label, it.icon, if (hidden) null else AppPictures.of(name), locked = false, hidden = false) }
  }

  /** The newest first. Away from the main thread. [front]: the app on the screen, first of all, whether Android has noted it yet or not. */
  fun read(context: Context, most: Int = MOST, front: String? = null): List<Recent> {
    val used = RecentsOverride.usedApps(context)
    val away = runCatching { JSONObject(text(context, "recentsClosedAt") ?: "{}") }.getOrDefault(JSONObject())
    // Without "Usage access" only what was opened from the launcher itself is known.
    val all = if (used.isNotEmpty()) used.filter { (it["at"] as Double) > away.optDouble(it["packageName"] as String, 0.0) }.map { it["packageName"] as String }
    else names(context, "recentApps") - names(context, "recentsClosed").toSet()
    val hiddenApps = options(context).optJSONArray("hidden")?.let { a -> List(a.length()) { a.optString(it) } }.orEmpty().toSet()
    val locked = names(context, "recentsLocked").toSet()
    val hidden = names(context, "recentsHidden").toSet()
    return (if (front == null) all else listOf(front) + (all - front)).asSequence().filter { it !in hiddenApps }.mapNotNull { name ->
      known(context, name)?.let { Recent(name, it.label, it.icon, if (name in hidden) null else AppPictures.of(name), name in locked, name in hidden) }
    }.take(most).toList()
  }

  fun close(context: Context, gone: Collection<String>) {
    val now = System.currentTimeMillis()
    val before = runCatching { JSONObject(text(context, "recentsClosedAt") ?: "{}") }.getOrDefault(JSONObject())
    val at = JSONObject()
    before.keys().forEach { if (now - before.optDouble(it, 0.0) < FORGET_MS) at.put(it, before.opt(it)) }
    gone.forEach { at.put(it, now.toDouble()) }
    write(context, "recentsClosedAt", at)
    write(context, "recentsClosed", JSONArray(names(context, "recentsClosed") - gone.toSet() + gone))
    gone.forEach(AppPictures::forget)
  }

  private fun mark(context: Context, key: String, name: String, on: Boolean) = write(context, key, JSONArray(if (on) names(context, key) - name + name else names(context, key) - name))
  fun lock(context: Context, name: String, on: Boolean) = mark(context, "recentsLocked", name, on)
  fun hide(context: Context, name: String, on: Boolean) {
    if (on) AppPictures.forget(name)
    mark(context, "recentsHidden", name, on)
  }
  fun isHidden(context: Context, name: String) = name in names(context, "recentsHidden")

  /** Whether it can be opened, and with which page, as far as that is known. */
  fun door(context: Context, name: String): Pair<Boolean, String?> =
    if (Copies.isOne(name)) Copies.page(context, name).let { (it != null) to it?.componentName?.className } else opener(context, name).let { (it != null) to it?.component?.className }

  /** Opens it, a second copy too, or brings it to the front as it was. False when there is no such app. */
  fun start(context: Context, name: String, options: android.os.Bundle?): Boolean {
    if (Copies.isOne(name)) return Copies.start(context, name, options)
    val intent = opener(context, name) ?: return false
    Copies.opens(name)
    context.startActivity(intent, options)
    return true
  }

  /** What opens one of the person's own apps: its first page, or where it was. */
  fun opener(context: Context, name: String): Intent? =
    (if (name == RecentsOverride.DIALER) Intent().setComponent(ComponentName(context.packageName, RecentsOverride.DIALER_ACTIVITY))
    else context.packageManager.getLaunchIntentForPackage(name))?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
}

/** Whether what lies on the screen is really this app: the last word on a floating window or on split view. */
internal fun windowsOf(service: AccessibilityService, name: String): List<Rect> = runCatching {
  service.windows.filter { it.type == android.view.accessibility.AccessibilityWindowInfo.TYPE_APPLICATION && it.root?.packageName == name }
    .map { w -> Rect().also { w.getBoundsInScreen(it) } }
}.getOrDefault(emptyList())
