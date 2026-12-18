package expo.modules.launcherkit

import android.Manifest
import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.HardwareRenderer
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.RenderNode
import android.graphics.Shader
import android.hardware.HardwareBuffer
import android.media.ImageReader
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.telephony.ServiceState
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import android.text.format.DateFormat
import android.view.Display
import android.view.GestureDetector
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import java.util.Calendar
import java.util.concurrent.Executors
import org.json.JSONObject

/**
 * The Pixel-style status row over every app. Android draws its own status bar and does not let an app restyle
 * it, so this puts a solid strip over it (an accessibility overlay, the same kind the top-edge swipe uses)
 * and draws the clock, the app icons of new notifications, the signal of each SIM that is on, Wi-Fi, Bluetooth, the iOS 27 battery and a call
 * pill itself. It does not read the screen: only the time, battery, radios and call state of the phone.
 * It steps aside on the home screen (the launcher draws the same row there), on the lock screen and when
 * the phone is turned sideways. It takes the colour of the app in front: a screenshot (Android 11+), read
 * only along a thin line just below the status bar and thrown away at once, gives the colour of every part of
 * that line, and the strip copies it, so it looks see-through: a blue header goes on up behind the clock, a light
 * app gets a light strip with dark icons. Black until the first reading, and when it can't be read. A Live
 * Alerts capsule (a ride, an order, a timer) takes the middle when no call does.
 */
class StatusStrip(private val service: AccessibilityService) {
  private val wm = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager
  private val main = Handler(Looper.getMainLooper())
  private val density = service.resources.displayMetrics.density
  private var view: StripView? = null
  private var home = false
  /** The launcher's panel screen (Quick Settings / notifications) is in front: this bar covers Android's own, in the panel's colour. */
  @Volatile private var panelFront = false

  /** One of this launcher's own screens is in front (they draw their own status row and charging animation). */
  val ownScreenInFront: Boolean get() = home
  /** The app in front. Its own Live Alert stays out of the capsule while it is open (it already shows it). */
  @Volatile private var frontPackage: String? = null
  private var callSince: Long? = null
  @Volatile
  private var sampling = false
  // The icons of apps that posted a live notification: the most recent 40 stay, so it never grows without end.
  private val iconCache = object : LinkedHashMap<String, Bitmap>(16, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Bitmap>?): Boolean = size > 40
  }
  private var touch: View? = null
  private var touchKey: String? = null
  private var lastSample = 0L
  /** The bar colour last read for each app (the 30 most recent), and the last colour shown: a new bar starts from these, never black. */
  private val colorsByApp = object : LinkedHashMap<String, IntArray>(16, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, IntArray>?): Boolean = size > 30
  }
  private var lastColors: IntArray? = null
  /** Until then the bar stays over the launcher's own Phone / panel screens, so their own row can draw underneath without a gap. */
  @Volatile private var handoverUntil = 0L
  /** Live Alerts put away by a swipe to the right (here or on the home screen), until they end. Shared with the app. */
  private val hiddenLive = LinkedHashSet<String>()
  /** Which Live Alert shows when there are several (a swipe to the left moves on). */
  private var liveIndex = 0
  private val sampler = Executors.newSingleThreadExecutor()

  @Volatile
  var enabled: Boolean =
    service.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_ENABLED, true)
    private set

  private val tick = object : Runnable {
    override fun run() {
      try {
        refresh()
      } catch (e: Exception) {
      }
      // A running clock in the capsule needs a tick each second; otherwise every two seconds is enough.
      main.postDelayed(this, if (view?.snapshot?.live?.clock == true) 1000L else 2000L)
    }
  }

  /** A notification banner starts or ends: step aside at once, and come back the moment it ends. */
  private val peekEnd = Runnable { refresh() }
  private val onPeek: () -> Unit = {
    main.post {
      refresh()
      main.removeCallbacks(peekEnd)
      val left = NotificationCenterService.peekUntil - System.currentTimeMillis()
      if (left > 0) main.postDelayed(peekEnd, left + 50)
    }
  }

  fun start() {
    main.removeCallbacks(tick)
    main.post(tick)
    NotificationCenterService.peekListeners.add(onPeek)
  }

  /** The screen went off: nothing to draw or read until it is back on. */
  fun pause() {
    main.removeCallbacks(tick)
    main.removeCallbacks(afterScroll)
    remove()
  }

  /** The screen is on again. */
  fun resume() {
    if (!enabled) return
    start()
  }

  fun stop() {
    NotificationCenterService.peekListeners.remove(onPeek)
    main.removeCallbacks(peekEnd)
    main.removeCallbacks(tick)
    main.removeCallbacks(afterScroll)
    remove()
    sampler.execute {
      runCatching { picRenderer?.destroy() }
      runCatching { picReader?.close() }
      picRenderer = null
      picReader = null
      runCatching { gpuRenderer?.destroy() }
      runCatching { gpuReader?.close() }
      gpuRenderer = null
      gpuReader = null
    }
  }

  fun setEnabled(on: Boolean) {
    enabled = on
    main.post { refresh() }
  }

  /** The app now in front: the home screen of this launcher draws its own row, so the strip steps aside there. */
  fun onWindow(packageName: String, className: String?) {
    if (packageName == "com.android.systemui" || packageName.contains("inputmethod") || packageName.contains("keyboard")) return
    // The screen recorder's floating chip is a window of its own, not an app in front.
    if (packageName.contains("screenrecord", true) || packageName.contains("recorder", true)) return
    if (packageName == service.packageName) {
      // This launcher's own screens (home, control centre, dialer) draw their own row: step aside. Only real
      // screens count: its floating chips and this strip's own window also send events and must not flip it.
      if (className != null && className.endsWith("Activity")) {
        home = true
        frontPackage = packageName
        panelFront = className.endsWith("ControlCenterActivity")
        if (panelFront) {
          // Android's own bar can show over the panel (a pull from the top reveals it, with its own clock and chips):
          // this bar stays on top of it, in the panel's colour, so there is one bar.
          val c = (service as? TopEdgeAccessibilityService)?.panelColor() ?: Color.rgb(249, 249, 255)
          view?.barColors = IntArray(COLUMNS) { c }
          handoverUntil = 0L
        } else if (className.endsWith("MainActivity")) {
          // The home screen: the bar goes at once (it showed the last app's colour over a still empty home).
          handoverUntil = 0L
          main.post { remove() }
        } else {
          // The Phone app, a panel: its own row needs a moment to draw, so this bar stays for 0.4 s, then steps aside.
          handoverUntil = SystemClock.uptimeMillis() + 400L
          main.postDelayed({ refresh() }, 420L)
        }
      } else return
    } else {
      // Any other app's window means an app is in front, whatever its screen class is called (many apps
      // don't end it with "Activity", and ignoring those left the strip hidden after leaving home).
      home = false
      panelFront = false
      frontPackage = packageName
    }
    // A new bar for this app starts from the colour read for it before, else the one just shown (not black).
    if (panelFront) {
      main.post { refresh() }
      return
    }
    view?.picture?.let { view?.picture = null; it.recycle() }
    if (!home) view?.barColors = colorsByApp[packageName] ?: lastColors ?: view?.barColors
    main.post { refresh() }
    // The new app needs a moment to draw before its colour can be read: a first look early, a second one settled.
    main.postDelayed({ sampleBackground(0) }, 150)
    main.postDelayed({ sampleBackground(0) }, 450)
  }

  private val afterScroll = Runnable { if (!home && !locked()) sampleBackground(2500) }

  /** A page in the app in front scrolled: its colour under the bar may have changed. Read once it settles. */
  fun onScrolled() {
    if (home || view == null) return
    main.removeCallbacks(afterScroll)
    main.postDelayed(afterScroll, 600)
  }

  /**
   * Reads the colour of the app just below the status bar: one thin line of a screenshot, thrown away
   * at once. [minGap] is how long since the last reading must have passed (the phone limits how often a
   * screenshot may be taken). Where it can't be taken the strip keeps its colour.
   */
  private fun sampleBackground(minGap: Long) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R || view == null || panelFront) return
    val now = SystemClock.uptimeMillis()
    // A reading that never came back (the service was restarted) must not block the next ones for good.
    if (sampling && now - lastSample > 5000) sampling = false
    if (sampling) return
    if (now - lastSample < maxOf(minGap, 400L)) return
    lastSample = now
    sampling = true
    if (!sampleWindowPicture()) sampleColours()
  }

  /** The id of the app window in front (the one the person is using), or null. */
  private fun frontWindowId(): Int? = try {
    service.windows.firstOrNull { it.type == android.view.accessibility.AccessibilityWindowInfo.TYPE_APPLICATION && it.isActive }?.id
  } catch (e: Exception) {
    null
  }

  /**
   * Android 14+: reads the app's OWN window (a picture of that window alone: no system bar, none of this launcher's
   * windows) and keeps only its top rows, the part the status bar covers. The strip then draws that picture, so the
   * bar looks truly see-through: photos, gradients and banners behind it show. The picture is thrown away when the
   * app in front changes. Returns false where it can't be asked (older Android, no app window), and the colour
   * reading below is used; when the window can't be read (a protected screen) that is used too.
   */
  private fun sampleWindowPicture(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return false
    val id = frontWindowId() ?: return false
    return try {
      service.takeScreenshotOfWindow(
        id,
        sampler,
        object : AccessibilityService.TakeScreenshotCallback {
          override fun onSuccess(result: AccessibilityService.ScreenshotResult) {
            var ok = false
            try {
              val hardware = Bitmap.wrapHardwareBuffer(result.hardwareBuffer, result.colorSpace)
              if (hardware != null) {
                // The graphics chip shrinks just the top rows (a few KB come back); the whole window (about 10 MB) is
                // copied only where that fails.
                val small = runCatching { topPictureGpu(hardware) }.getOrNull() ?: topPictureCopy(hardware)
                hardware.recycle()
                if (small != null) {
                  val line = Bitmap.createScaledBitmap(small, COLUMNS, 1, true)
                  val colors = IntArray(COLUMNS) { line.getPixel(it, 0) }
                  line.recycle()
                  // Fully see-through rows mean nothing was drawn there: not a picture to show.
                  val opaque = colors.all { Color.alpha(it) >= 250 }
                  if (opaque) {
                    ok = true
                    main.post { applyPicture(small, colors) }
                  } else {
                    small.recycle()
                  }
                }
              }
            } catch (e: Exception) {
              // the colour reading below takes over
            } finally {
              try { result.hardwareBuffer.close() } catch (e: Exception) { }
            }
            if (!ok) main.post { sampleColours() } else sampling = false
          }

          override fun onFailure(errorCode: Int) {
            // A protected screen or a window that went away: read the colour under the bar instead.
            main.post { sampleColours() }
          }
        }
      )
      true
    } catch (e: Exception) {
      false
    }
  }

  private var picReader: ImageReader? = null
  private var picRenderer: HardwareRenderer? = null
  private var picW = 0
  private var picH = 0

  /** How many rows of the window the bar covers. */
  private fun barRows(hardware: Bitmap) = minOf(maxOf(statusBarHeight(), (28 * density).toInt()), hardware.height)

  /**
   * The bar's rows of the app's window at half size, shrunk by the graphics chip: only that small picture (a few KB)
   * is read back, not the window. Null where it can't be done.
   */
  private fun topPictureGpu(hardware: Bitmap): Bitmap? {
    val rows = barRows(hardware)
    if (rows <= 0) return null
    // A multiple of 64 wide: some graphics drivers draw only the first 64 pixels of other widths.
    val w = ((hardware.width / 2 + 63) / 64) * 64
    val h = maxOf(1, rows / 2)
    if (picReader == null || picW != w || picH != h) {
      runCatching { picRenderer?.destroy() }
      runCatching { picReader?.close() }
      picRenderer = null
      picReader = null
      picW = w
      picH = h
    }
    val reader = picReader ?: ImageReader.newInstance(
      w, h, PixelFormat.RGBA_8888, 1,
      HardwareBuffer.USAGE_CPU_READ_OFTEN or HardwareBuffer.USAGE_GPU_COLOR_OUTPUT
    ).also { picReader = it }
    val renderer = picRenderer ?: HardwareRenderer().also {
      it.setSurface(reader.surface)
      picRenderer = it
    }
    val node = RenderNode("statusStripPicture")
    node.setPosition(0, 0, w, h)
    val canvas = node.beginRecording()
    try {
      canvas.drawBitmap(hardware, Rect(0, 0, hardware.width, rows), Rect(0, 0, w, h), Paint(Paint.FILTER_BITMAP_FLAG))
    } finally {
      node.endRecording()
    }
    renderer.setContentRoot(node)
    val drawn = renderer.createRenderRequest().setWaitForPresent(true).syncAndDraw()
    val failed = HardwareRenderer.SYNC_LOST_SURFACE_REWARD_IF_FOUND or HardwareRenderer.SYNC_CONTEXT_IS_STOPPED or HardwareRenderer.SYNC_FRAME_DROPPED
    if ((drawn and failed) != 0) return null
    val image = reader.acquireLatestImage() ?: return null
    try {
      val plane = image.planes[0]
      val src = plane.buffer
      val stride = plane.rowStride
      val tight = java.nio.ByteBuffer.allocate(w * 4 * h)
      val row = ByteArray(w * 4)
      for (y in 0 until h) {
        src.position(y * stride)
        src.get(row)
        tight.put(row)
      }
      tight.rewind()
      val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
      out.copyPixelsFromBuffer(tight)
      return out
    } finally {
      image.close()
    }
  }

  /** The same picture by copying the whole window to memory first (the way where the graphics chip can't). */
  private fun topPictureCopy(hardware: Bitmap): Bitmap? {
    val soft = hardware.copy(Bitmap.Config.ARGB_8888, false) ?: return null
    val top = Bitmap.createBitmap(soft, 0, 0, soft.width, barRows(hardware))
    if (top !== soft) soft.recycle()
    // Half size is plenty for a bar a few dozen pixels tall.
    val small = Bitmap.createScaledBitmap(top, maxOf(1, top.width / 2), maxOf(1, top.height / 2), true)
    if (small !== top) top.recycle()
    return small
  }

  /** Shows [picture] as the bar's background (and its colours, for the colour of the clock and icons). */
  private fun applyPicture(picture: Bitmap, colors: IntArray) {
    val v = view
    if (panelFront || v == null) {
      picture.recycle()
      return
    }
    val old = v.picture
    v.picture = picture
    old?.recycle()
    v.barColors = colors
    lastColors = colors
    frontPackage?.let { colorsByApp[it] = colors }
  }

  /** The colour along a thin line just under the bar (the way it was read before 14, and where the picture fails). */
  private fun sampleColours() {
    try {
      service.takeScreenshot(
        Display.DEFAULT_DISPLAY,
        sampler,
        object : AccessibilityService.TakeScreenshotCallback {
          override fun onSuccess(result: AccessibilityService.ScreenshotResult) {
            try {
              val hardware = Bitmap.wrapHardwareBuffer(result.hardwareBuffer, result.colorSpace)
              if (hardware != null) {
                val color = runCatching { lineBelowBarGpu(hardware) }.getOrNull()?.takeIf { !tailBlank(it) } ?: lineBelowBar(hardware)
                hardware.recycle()
                if (color != null) main.post { view?.picture?.let { p -> view?.picture = null; p.recycle() }; applyColors(despeckle(color)) }
              }
            } catch (e: Exception) {
              // keep the colour it has
            } finally {
              try { result.hardwareBuffer.close() } catch (e: Exception) { }
              sampling = false
            }
          }

          override fun onFailure(errorCode: Int) {
            sampling = false
          }
        }
      )
    } catch (e: Exception) {
      sampling = false
    }
  }

  /** A reading whose last quarter is pure white while the first quarter is not: the graphics chip did not draw all of it. */
  private fun tailBlank(c: IntArray): Boolean {
    val q = c.size / 4
    if (q == 0) return false
    fun white(x: Int) = Color.red(x) > 250 && Color.green(x) > 250 && Color.blue(x) > 250
    return c.takeLast(q).all(::white) && !c.take(q).all(::white)
  }

  // Reused for every reading (only ever touched on the [sampler] thread).
  private var gpuReader: ImageReader? = null
  private var gpuRenderer: HardwareRenderer? = null

  /**
   * The same line read by the graphics chip: it shrinks a few rows under the status bar to [COLUMNS] x 4 pixels
   * and only those (under 1 KB) are copied out, instead of copying the whole screen (about 10 MB) to read one
   * line. Null where it can't, and the full copy is used instead.
   */
  private fun lineBelowBarGpu(hardware: Bitmap): IntArray? {
    val y = statusBarHeight() + 4
    if (y + 4 >= hardware.height) return null
    // 192 wide (a multiple of 64): some graphics drivers draw only the first 64 pixels of a 96 wide target, which left
    // the right third of the bar white.
    val w = COLUMNS * 8
    val reader = gpuReader ?: ImageReader.newInstance(
      w, 1, PixelFormat.RGBA_8888, 1,
      HardwareBuffer.USAGE_CPU_READ_OFTEN or HardwareBuffer.USAGE_GPU_COLOR_OUTPUT
    ).also { gpuReader = it }
    val renderer = gpuRenderer ?: HardwareRenderer().also {
      it.setSurface(reader.surface)
      gpuRenderer = it
    }
    val node = RenderNode("statusStripSample")
    node.setPosition(0, 0, w, 1)
    val canvas = node.beginRecording()
    try {
      canvas.drawBitmap(hardware, Rect(0, y, hardware.width, y + 4), Rect(0, 0, w, 1), Paint(Paint.FILTER_BITMAP_FLAG))
    } finally {
      node.endRecording()
    }
    renderer.setContentRoot(node)
    val drawn = renderer.createRenderRequest().setWaitForPresent(true).syncAndDraw()
    val failed = HardwareRenderer.SYNC_LOST_SURFACE_REWARD_IF_FOUND or HardwareRenderer.SYNC_CONTEXT_IS_STOPPED or HardwareRenderer.SYNC_FRAME_DROPPED
    if ((drawn and failed) != 0) return null
    val image = reader.acquireLatestImage() ?: return null
    try {
      val plane = image.planes[0]
      val buf = plane.buffer
      val step = plane.pixelStride
      return IntArray(COLUMNS) { i ->
        // Eight shrunk pixels per part, averaged, so a thin line of text doesn't colour the bar.
        var r = 0
        var g = 0
        var b = 0
        for (k in 0 until 8) {
          val at = (i * 8 + k) * step
          r += buf.get(at).toInt() and 0xff
          g += buf.get(at + 1).toInt() and 0xff
          b += buf.get(at + 2).toInt() and 0xff
        }
        Color.rgb(r / 8, g / 8, b / 8)
      }
    } finally {
      image.close()
    }
  }

  /** The colours along a line a few pixels under the status bar, left to right, or null when it can't be read. */
  private fun lineBelowBar(hardware: Bitmap): IntArray? {
    val y = statusBarHeight() + 6
    if (y >= hardware.height) return null
    val soft = hardware.copy(Bitmap.Config.ARGB_8888, false) ?: return null
    try {
      val n = COLUMNS
      return IntArray(n) { i ->
        // A few pixels in each part, averaged, so a thin line of text doesn't colour the bar.
        var r = 0
        var g = 0
        var b = 0
        for (k in 0 until 3) {
          val px = soft.getPixel(((i + (k + 1) / 4f) * soft.width / n).toInt().coerceIn(0, soft.width - 1), y)
          r += Color.red(px)
          g += Color.green(px)
          b += Color.blue(px)
        }
        Color.rgb(r / 3, g / 3, b / 3)
      }
    } finally {
      soft.recycle()
    }
  }

  /**
   * Each part takes the middle colour of the five around it, so one or two parts that caught something else (a round
   * Back button's edge, a glow) don't paint a patch of another colour at the end of the bar.
   */
  private fun despeckle(colors: IntArray): IntArray {
    val n = colors.size
    if (n < 5) return colors
    return IntArray(n) { i ->
      val lo = (i - 2).coerceIn(0, n - 5)
      val w = (lo until lo + 5).map { colors[it] }
      fun mid(f: (Int) -> Int) = w.map(f).sorted()[2]
      Color.rgb(mid { Color.red(it) }, mid { Color.green(it) }, mid { Color.blue(it) })
    }
  }

  private fun applyColors(colors: IntArray) {
    if (panelFront) return
    val v = view ?: return
    val current = v.barColors
    var far = 0
    if (current != null && current.size == colors.size) {
      for (i in colors.indices) {
        far += Math.abs(Color.red(colors[i]) - Color.red(current[i])) + Math.abs(Color.green(colors[i]) - Color.green(current[i])) +
          Math.abs(Color.blue(colors[i]) - Color.blue(current[i]))
      }
      far /= colors.size
    } else {
      far = 999
    }
    // Small differences are noise (a gradient, a changing header): leave the strip as it is.
    if (far > 20) {
      v.barColors = colors
      lastColors = colors
      frontPackage?.let { colorsByApp[it] = colors }
    }
  }

  private fun locked(): Boolean = service.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true

  private fun shouldShow(): Boolean {
    if (!enabled) return false
    if (service.resources.configuration.orientation != Configuration.ORIENTATION_PORTRAIT) return false
    if (service.getSystemService(PowerManager::class.java)?.isInteractive == false) return false
    // Android's notification banner is up: the strip would cover its top (it sits above every window).
    if (NotificationCenterService.peeking()) return false
    // The lock screen gets this row too (the launcher's home, which draws its own, is hidden behind it there).
    if (home && !panelFront && !locked() && SystemClock.uptimeMillis() >= handoverUntil) return false
    return true
  }

  private fun refresh() {
    try {
      if (!shouldShow()) {
        remove()
        return
      }
      val v = view ?: add() ?: return
      val next = read()
      // Redrawn only when something shown changed (it was redrawn every 1 to 2 s whatever happened).
      if (!same(v.snapshot, next)) {
        v.snapshot = next
        v.invalidate()
      }
      syncTouch(v)
      // A screen picture is real work for the phone (it heats up when this runs every few seconds): the colour is
      // read when the app in front changes (onWindow) or a page stops scrolling (onScrolled), with a check once a
      // minute for anything else; on the lock screen, which doesn't change, once.
      if (!locked()) sampleBackground(12_000) else if (v.barColors == null) sampleBackground(0)
    } catch (e: Exception) {
      // Keep the strip on screen: the next tick reads again. (Taking it down here made it flash.)
    }
  }

  private fun statusBarHeight(): Int {
    val id = service.resources.getIdentifier("status_bar_height", "dimen", "android")
    return if (id > 0) service.resources.getDimensionPixelSize(id) else (28 * density).toInt()
  }

  private fun add(): StripView? {
    val v = StripView(service, density)
    v.barColors = if (panelFront) {
      val c = (service as? TopEdgeAccessibilityService)?.panelColor() ?: Color.rgb(249, 249, 255)
      IntArray(COLUMNS) { c }
    } else {
      (if (home) null else frontPackage?.let { colorsByApp[it] }) ?: lastColors
    }
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      maxOf(statusBarHeight(), (28 * density).toInt()),
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      // Touches fall through to the top-edge swipe zones below it.
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
      PixelFormat.OPAQUE
    ).apply {
      gravity = Gravity.TOP or Gravity.START
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      }
    }
    return try {
      wm.addView(v, params)
      view = v
      v
    } catch (e: Exception) {
      null
    }
  }

  private fun remove() {
    view?.let { runCatching { wm.removeView(it) } }
    view = null
    removeTouch()
  }

  private fun removeTouch() {
    touch?.let { runCatching { wm.removeView(it) } }
    touch = null
    touchKey = null
  }

  /** A small see-through window over the capsule that takes a tap (the strip itself lets touches through). */
  private fun syncTouch(v: StripView) {
    val live = v.snapshot?.live
    // On the lock screen the capsule is only shown: what it opens needs the phone unlocked.
    val showing = live != null && (!SHOW_CALL_PILL || v.snapshot?.call == "idle") && !locked()
    if (!showing || live == null) {
      removeTouch()
      return
    }
    val frame = v.capsuleFrame(live)
    val w = frame.width().toInt()
    val h = frame.height().toInt()
    val params = WindowManager.LayoutParams(
      w,
      h,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.TOP or Gravity.START
      // The strip sits at the very top left of the screen, so its own coordinates are the screen's.
      x = frame.left.toInt()
      this.y = frame.top.toInt().coerceAtLeast(0)
    }
    touchKey = live.key
    val existing = touch
    if (existing != null) {
      runCatching { wm.updateViewLayout(existing, params) }
      return
    }
    val tap = View(service)
    tap.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    // Touch: open what it is about. Swipe left: the next alert. Swipe right: hide it. Hold: the notification centre.
    val gestures = GestureDetector(service, object : GestureDetector.SimpleOnGestureListener() {
      override fun onDown(e: MotionEvent) = true

      override fun onSingleTapUp(e: MotionEvent): Boolean {
        touchKey?.let { key -> runCatching { NotificationCenterService.open(service.applicationContext, key) } }
        return true
      }

      override fun onLongPress(e: MotionEvent) {
        runCatching { EdgeTriggerService.openPanel(service, EdgeTriggerService.PANEL_NOTIFICATIONS) }
      }

      override fun onFling(e1: MotionEvent?, e2: MotionEvent, velocityX: Float, velocityY: Float): Boolean {
        if (Math.abs(velocityX) < Math.abs(velocityY)) return false
        if (velocityX < 0) liveIndex++ else touchKey?.let { hideLive(it) }
        main.post { refresh() }
        return true
      }
    })
    tap.setOnTouchListener { v, event ->
      val handled = try { gestures.onTouchEvent(event) } catch (e: Exception) { false }
      if (event.action == MotionEvent.ACTION_UP) v.performClick()
      handled
    }
    try {
      wm.addView(tap, params)
      touch = tap
    } catch (e: Exception) {
      touch = null
    }
  }

  // ---- what the phone is doing --------------------------------------------------------------

  /** The app's "Battery percentage" choice (it saves all settings as one JSON text). */
  private fun percentMode(ctx: Context): Int = try {
    val raw = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("setting:launcherSettings", null)
    when (if (raw == null) "inside" else org.json.JSONObject(raw).optString("batteryPercent", "inside")) {
      "outside" -> 1
      "off" -> 2
      else -> 0
    }
  } catch (e: Exception) {
    0
  }

  private fun read(): Snapshot {
    val ctx = service.applicationContext
    val battery = ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
    val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
    val status = battery?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
    val airplane = Settings.Global.getInt(ctx.contentResolver, Settings.Global.AIRPLANE_MODE_ON, 0) == 1
    val wifi = try {
      ctx.getSystemService(WifiManager::class.java)?.isWifiEnabled == true
    } catch (e: Exception) {
      false
    }
    val bluetooth = try {
      ctx.getSystemService(BluetoothManager::class.java)?.adapter?.isEnabled == true
    } catch (e: Exception) {
      false
    }
    val cal = Calendar.getInstance()
    val h = if (DateFormat.is24HourFormat(ctx)) cal.get(Calendar.HOUR_OF_DAY) else (cal.get(Calendar.HOUR).let { if (it == 0) 12 else it })
    val onLock = locked()
    // The lock screen has its own big clock: the network's name takes the time's place there, as on an iPhone.
    val clock = if (onLock) carrierName(ctx) else "%d:%02d".format(h, cal.get(Calendar.MINUTE))
    val phone = callState(ctx)
    return Snapshot(
      clock = clock,
      battery = if (level >= 0 && scale > 0) level * 100 / scale else -1,
      charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL,
      wifi = wifi && !airplane,
      bluetooth = bluetooth,
      airplane = airplane,
      sims = if (airplane) emptyList() else cachedSims(ctx),
      call = phone,
      callSince = callSince,
      live = if (phone == "idle") readLive(ctx, onLock) else null,
      // Which apps have new notifications is not shown on the lock screen.
      notes = if (onLock) emptyList() else noteIcons(ctx),
      recording = screenRecording(),
      saver = try { ctx.getSystemService(PowerManager::class.java)?.isPowerSaveMode == true } catch (e: Exception) { false },
      percentMode = percentMode(ctx)
    )
  }

  /** The mobile network's name (airtel, Jio...), or "" with no SIM or in airplane mode. */
  private fun carrierName(ctx: Context): String = try {
    ctx.getSystemService(android.telephony.TelephonyManager::class.java)?.networkOperatorName?.trim()?.take(14) ?: ""
  } catch (e: Exception) {
    ""
  }

  /**
   * The apps that have new notifications, newest first, one icon each (like the icons Android shows on the left
   * of its own status bar). Silent ones (ongoing, low importance) and this launcher's own are left out.
   */
  private var noteIconsVersion = -1L
  private var noteIconsCache: List<Bitmap> = emptyList()

  private var recVersion = -1L
  private var recCache = false

  /** Whether the phone's screen recorder is running: its ongoing notification (read again only when notifications change). */
  private fun screenRecording(): Boolean {
    val v = NotificationCenterService.version.toLong()
    if (v == recVersion && NotificationCenterService.instance != null) return recCache
    recVersion = v
    recCache = try {
      activeNotifications()?.any { sbn ->
        val n = sbn.notification
        val ongoing = n.flags and android.app.Notification.FLAG_ONGOING_EVENT != 0
        val text = (n.extras.getCharSequence(android.app.Notification.EXTRA_TITLE)?.toString() ?: "") + " " +
          (n.extras.getCharSequence(android.app.Notification.EXTRA_TEXT)?.toString() ?: "")
        ongoing && (sbn.packageName.contains("screenrecord", true) || sbn.packageName.contains("recorder", true) ||
          text.contains("screen record", true))
      } == true
    } catch (e: Exception) {
      false
    }
    return recCache
  }

  /** The row's notification icons, worked out again only when a notification came or went. */
  private fun noteIcons(ctx: Context): List<Bitmap> {
    val v = NotificationCenterService.version.toLong()
    if (v == noteIconsVersion && NotificationCenterService.instance != null) return noteIconsCache
    noteIconsVersion = v
    noteIconsCache = readNoteIcons(ctx)
    return noteIconsCache
  }

  private fun readNoteIcons(ctx: Context): List<Bitmap> {
    return try {
      val listener = NotificationCenterService.instance ?: return emptyList()
      val active = activeNotifications() ?: return emptyList()
      val ranking = try { listener.currentRanking } catch (e: Exception) { null }
      val rank = android.service.notification.NotificationListenerService.Ranking()
      val apps = LinkedHashSet<String>()
      for (sbn in active.sortedByDescending { it.postTime }) {
        val n = sbn.notification
        if (sbn.packageName == ctx.packageName) continue
        if (n.flags and (android.app.Notification.FLAG_ONGOING_EVENT or android.app.Notification.FLAG_FOREGROUND_SERVICE) != 0) continue
        val low = ranking != null && ranking.getRanking(sbn.key, rank) &&
          rank.importance < android.app.NotificationManager.IMPORTANCE_DEFAULT
        if (low) continue
        apps.add(sbn.packageName)
        if (apps.size >= MAX_NOTE_ICONS) break
      }
      apps.mapNotNull { iconOf(ctx, it) }
    } catch (e: Exception) {
      emptyList()
    }
  }

  private var liveSettingsRaw: String? = "unread"
  private var liveEnabled = true
  private val liveOff = HashSet<String>()

  /** The ongoing thing to show in the capsule (a ride, an order, a timer), or null. Follows the app's Live Alerts settings. */
  private fun readLive(ctx: Context, onLock: Boolean = false): Live? {
    try {
      // The settings are read again only when they changed (this runs every two seconds).
      val raw = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("setting:liveAlerts", null)
      if (raw != liveSettingsRaw) {
        liveSettingsRaw = raw
        liveOff.clear()
        liveEnabled = true
        if (raw != null) {
          val o = JSONObject(raw)
          liveEnabled = o.optBoolean("enabled", true)
          o.optJSONArray("off")?.let { arr -> for (i in 0 until arr.length()) liveOff.add(arr.getString(i)) }
        }
      }
      if (!liveEnabled) return null
      val off = liveOff
      val active = activeNotifications() ?: return null
      val now = System.currentTimeMillis()
      loadHiddenLive(ctx)
      // A group's summary repeats its own notifications: leave it out when they are there.
      val groupsWithChildren = active
        .filter { it.notification.flags and android.app.Notification.FLAG_GROUP_SUMMARY == 0 }
        .map { it.packageName + "|" + it.notification.group }
        .toSet()
      val found = ArrayList<Pair<Long, android.service.notification.StatusBarNotification>>()
      for (sbn in active) {
        val n = sbn.notification
        if (sbn.packageName == ctx.packageName || sbn.packageName in off) continue
        if (n.flags and android.app.Notification.FLAG_GROUP_SUMMARY != 0 && (sbn.packageName + "|" + n.group) in groupsWithChildren) continue
        if (n.flags and (android.app.Notification.FLAG_ONGOING_EVENT or android.app.Notification.FLAG_FOREGROUND_SERVICE) == 0) continue
        // Media has its own place; a call (another phone app's, ringing or with its timer) is shown, as on home.
        if (n.category == "transport" || n.category == "call") continue
        val e = n.extras
        val max = e.getInt(android.app.Notification.EXTRA_PROGRESS_MAX, 0)
        val determinate = max > 0 && !e.getBoolean(android.app.Notification.EXTRA_PROGRESS_INDETERMINATE, false)
        val promoted = isPromoted(n)
        val short = e.getCharSequence("android.shortCriticalText")?.toString()
        val chrono = e.getBoolean(android.app.Notification.EXTRA_SHOW_CHRONOMETER, false)
        if (!(promoted || chrono || !short.isNullOrBlank())) {
          // A bar on its own counts only while it moves: not finished (a download left at 100%) and updated
          // in the last two minutes (not a sync bar that stopped).
          if (!determinate) continue
          // Started and not finished: a bar parked at 0% (an idle VPN or security "scan") is not going on.
          val value = e.getInt(android.app.Notification.EXTRA_PROGRESS, 0)
          if (value <= 0 || value >= max) continue
          if (now - sbn.postTime > STALE_PROGRESS_MS) continue
        }
        found.add(((if (promoted) 1L shl 50 else 0L) + sbn.postTime) to sbn)
      }
      // Alerts that ended no longer need to stay hidden.
      val keys = found.map { it.second.key }.toSet()
      if (hiddenLive.retainAll(keys)) saveHiddenLive(ctx)
      // As on an iPhone, an app's own alert isn't repeated in the capsule while that app is open (a download
      // in Chrome, a ride in its app); it comes back as soon as the user leaves the app.
      val front = if (onLock) null else frontPackage
      val shown = found
        .filter { it.second.key !in hiddenLive && it.second.packageName != front }
        .sortedByDescending { it.first }
        .map { it.second }
      if (shown.isEmpty()) return null
      if (liveIndex >= shown.size) liveIndex = 0
      val sbn = shown[liveIndex]
      val n = sbn.notification
      val e = n.extras
      val max = e.getInt(android.app.Notification.EXTRA_PROGRESS_MAX, 0)
      val determinate = max > 0 && !e.getBoolean(android.app.Notification.EXTRA_PROGRESS_INDETERMINATE, false)
      val short = e.getCharSequence("android.shortCriticalText")?.toString()
      val title = e.getCharSequence(android.app.Notification.EXTRA_TITLE)?.toString()
      val clock = short.isNullOrBlank() && e.getBoolean(android.app.Notification.EXTRA_SHOW_CHRONOMETER, false)
      // A percentage and a progress line only once the bar has started: "0%" says nothing, the title does.
      val started = determinate && e.getInt(android.app.Notification.EXTRA_PROGRESS, 0) > 0
      val text = when {
        !short.isNullOrBlank() -> short
        clock -> {
          // The same running clock the app shows: 4:07, or 1:02:09 past an hour.
          val countDown = e.getBoolean(android.app.Notification.EXTRA_CHRONOMETER_COUNT_DOWN, false)
          val secs = (Math.max(0L, if (countDown) n.`when` - now else now - n.`when`) + 500) / 1000
          val h = secs / 3600
          val m = (secs % 3600) / 60
          val sec = secs % 60
          if (h > 0) "%d:%02d:%02d".format(h, m, sec) else "%d:%02d".format(m, sec)
        }
        started -> "${(e.getInt(android.app.Notification.EXTRA_PROGRESS, 0) * 100 / max).coerceIn(0, 100)}%"
        else -> title ?: ""
      }
      val progress = if (started) (e.getInt(android.app.Notification.EXTRA_PROGRESS, 0).toFloat() / max).coerceIn(0f, 1f) else null
      return Live(sbn.key, text, progress, iconOf(ctx, sbn.packageName), shown.size, clock)
    } catch (e: Exception) {
      return null
    }
  }

  /** Android 16+ marks a promoted Live Update with a flag; apps also ask for it in the extras. */
  private fun isPromoted(n: android.app.Notification): Boolean =
    n.extras.getBoolean("android.requestPromotedOngoing", false) || n.flags and FLAG_PROMOTED_ONGOING != 0

  /** The put-away alerts, as the app last wrote them (a swipe on the home screen counts too). */
  private fun loadHiddenLive(ctx: Context) {
    try {
      val raw = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_LIVE_HIDDEN, null) ?: return
      val arr = org.json.JSONArray(raw)
      hiddenLive.clear()
      for (i in 0 until arr.length()) hiddenLive.add(arr.getString(i))
    } catch (e: Exception) {
    }
  }

  private fun saveHiddenLive(ctx: Context) {
    try {
      val arr = org.json.JSONArray()
      hiddenLive.toList().takeLast(30).forEach { arr.put(it) }
      ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY_LIVE_HIDDEN, arr.toString()).apply()
    } catch (e: Exception) {
    }
  }

  private fun hideLive(key: String) {
    val ctx = service.applicationContext
    loadHiddenLive(ctx)
    hiddenLive.remove(key)
    hiddenLive.add(key)
    saveHiddenLive(ctx)
  }

  private fun iconOf(ctx: Context, pkg: String): Bitmap? {
    iconCache[pkg]?.let { return it }
    return try {
      val size = (22 * density).toInt()
      val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
      val d = ctx.packageManager.getApplicationIcon(pkg)
      d.setBounds(0, 0, size, size)
      d.draw(Canvas(bmp))
      iconCache[pkg] = bmp
      bmp
    } catch (e: Exception) {
      null
    }
  }

  private fun hasPhoneState(ctx: Context) =
    ctx.checkSelfPermission(Manifest.permission.READ_PHONE_STATE) == PackageManager.PERMISSION_GRANTED

  /** "idle", "ringing" or "offhook"; keeps when the call was first seen for the timer. */
  private fun callState(ctx: Context): String {
    var state = "idle"
    if (hasPhoneState(ctx)) {
      try {
        state = when (ctx.getSystemService(TelephonyManager::class.java).callState) {
          TelephonyManager.CALL_STATE_RINGING -> "ringing"
          TelephonyManager.CALL_STATE_OFFHOOK -> "offhook"
          else -> "idle"
        }
      } catch (e: Exception) {
        state = "idle"
      }
    }
    if (state == "offhook") {
      if (callSince == null) callSince = System.currentTimeMillis()
    } else {
      callSince = null
    }
    return state
  }

  private var simsCache: List<Sim> = emptyList()
  private var simsAt = 0L

  /** SIM bars change slowly: read them at most every 5 s (each read is several calls into the phone service). */
  private fun cachedSims(ctx: Context): List<Sim> {
    val now = SystemClock.uptimeMillis()
    if (simsAt == 0L || now - simsAt > 5000) {
      simsCache = sims(ctx)
      simsAt = now
    }
    return simsCache
  }

  private var notesCache: Array<android.service.notification.StatusBarNotification>? = null
  private var notesVersion = -1

  /**
   * The phone's notifications, read again only when one was posted or removed. Reading them is a call into
   * Android that copies every notification (pictures too), and the strip ticks every second or two.
   */
  private fun activeNotifications(): Array<android.service.notification.StatusBarNotification>? {
    val listener = NotificationCenterService.instance ?: return null
    val v = NotificationCenterService.version
    if (v != notesVersion || notesCache == null) {
      notesCache = try { listener.activeNotifications } catch (e: Exception) { null }
      notesVersion = v
    }
    return notesCache
  }

  /** The SIMs that are on and have service. */
  private fun sims(ctx: Context): List<Sim> {
    if (!hasPhoneState(ctx)) return emptyList()
    return try {
      val subs = ctx.getSystemService(SubscriptionManager::class.java)
      val base = ctx.getSystemService(TelephonyManager::class.java)
      val list = subs?.activeSubscriptionInfoList ?: return emptyList()
      list.sortedBy { it.simSlotIndex }.mapNotNull { info ->
        try {
          val tm = base.createForSubscriptionId(info.subscriptionId)
          if (tm.serviceState?.state != ServiceState.STATE_IN_SERVICE) return@mapNotNull null
          val level = if (Build.VERSION.SDK_INT >= 28) (tm.signalStrength?.level ?: 0) else 0
          val type = when (tm.dataNetworkType) {
            TelephonyManager.NETWORK_TYPE_NR -> "5G"
            TelephonyManager.NETWORK_TYPE_LTE -> "4G"
            TelephonyManager.NETWORK_TYPE_HSPAP,
            TelephonyManager.NETWORK_TYPE_HSPA,
            TelephonyManager.NETWORK_TYPE_HSDPA,
            TelephonyManager.NETWORK_TYPE_HSUPA,
            TelephonyManager.NETWORK_TYPE_UMTS -> "3G"
            TelephonyManager.NETWORK_TYPE_EDGE,
            TelephonyManager.NETWORK_TYPE_GPRS -> "2G"
            else -> ""
          }
          Sim(level, type)
        } catch (e: Exception) {
          null
        }
      }
    } catch (e: Exception) {
      emptyList()
    }
  }

  data class Sim(val level: Int, val type: String)

  /** Whether two readings would draw the same row (pictures compared by identity: they come from a cache). */
  private fun same(a: Snapshot?, b: Snapshot): Boolean {
    if (a == null) return false
    if (a.clock != b.clock || a.battery != b.battery || a.charging != b.charging || a.wifi != b.wifi ||
      a.bluetooth != b.bluetooth || a.airplane != b.airplane || a.sims != b.sims || a.call != b.call ||
      a.callSince != b.callSince || a.recording != b.recording || a.saver != b.saver || a.percentMode != b.percentMode
    ) return false
    if (a.notes.size != b.notes.size || a.notes.indices.any { a.notes[it] !== b.notes[it] }) return false
    val x = a.live
    val y = b.live
    if (x == null || y == null) return x == null && y == null
    return x.key == y.key && x.text == y.text && x.progress == y.progress && x.icon === y.icon && x.count == y.count && x.clock == y.clock
  }

  data class Snapshot(
    val clock: String,
    /** 0..100, -1 when unknown. */
    val battery: Int,
    val charging: Boolean,
    val wifi: Boolean,
    val bluetooth: Boolean,
    val airplane: Boolean,
    val sims: List<Sim>,
    val call: String,
    val callSince: Long?,
    val live: Live?,
    /** App icons of new notifications, newest first. */
    val notes: List<Bitmap>,
    /** The phone is recording its screen (a red dot after the clock). */
    val recording: Boolean = false,
    /** Battery saver is on (the battery is drawn amber). */
    val saver: Boolean = false,
    /** Where the battery's percentage goes: 0 inside the icon, 1 next to it, 2 not shown (Settings > Status bar). */
    val percentMode: Int = 0
  )

  /** One Live Alerts capsule: what to write in it and where a tap goes. */
  class Live(val key: String, val text: String, val progress: Float?, val icon: Bitmap?, val count: Int, val clock: Boolean = false)

  companion object {
    private const val PREFS = "launcher_kit"
    /** Shared with the app's Live Alerts (its setting "liveHidden"). */
    private const val KEY_LIVE_HIDDEN = "setting:liveHidden"
    private const val FLAG_PROMOTED_ONGOING = 0x00040000
    /** Same as the app's Live Alerts (STALE_PROGRESS_MS in liveAlerts.ts). */
    private const val STALE_PROGRESS_MS = 2 * 60 * 1000L
    private const val KEY_ENABLED = "status_strip_enabled"
    /** How many parts of the line under the status bar are read for colour. */
    const val COLUMNS = 24
    /** The black call pill (green handset and the call timer) in the middle of the bar: not wanted (owner, 18 Dec). */
    const val SHOW_CALL_PILL = false
    const val CAPSULE_DP = 26f
    const val MAX_NOTE_ICONS = 4

    fun saveEnabled(context: Context, on: Boolean) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_ENABLED, on).apply()
    }
  }
}

/** Draws the row. Sizes are in dp, scaled by [d]. */
private class StripView(context: Context, private val d: Float) : View(context) {
  var snapshot: StatusStrip.Snapshot? = null

  init {
    // Not part of what accessibility services see: it must not report window changes about itself.
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
  }

  /**
   * The colour of each part of the strip, left to right (null: plain black). The icons on each side turn
   * dark on a light part and white on a dark part.
   */
  var barColors: IntArray? = null
    set(value) {
      field = value
      shader = null
      invalidate()
    }
  /** The top rows of the app in front (Android 14+), drawn as the bar's background; null: the colours are used. */
  var picture: Bitmap? = null
    set(value) {
      field = value
      invalidate()
    }
  private val pictureRect = Rect()
  private val picturePaint = Paint(Paint.FILTER_BITMAP_FLAG)

  private var shader: Shader? = null
  private val bar = Paint()

  // "white" is the icon ink: white on a dark strip, near-black on a light one.
  private var white = Color.WHITE
  private var dim = Color.argb(115, 255, 255, 255)

  private fun luminance(c: Int) = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000

  private fun ink(from: Float, to: Float) {
    val colors = barColors
    val light = if (colors == null) false else {
      val a = (colors.size * from).toInt().coerceIn(0, colors.size - 1)
      val b = (colors.size * to).toInt().coerceIn(a + 1, colors.size)
      colors.slice(a until b).map { luminance(it) }.average() > 150
    }
    white = if (light) Color.rgb(17, 17, 17) else Color.WHITE
    dim = Color.argb(115, Color.red(white), Color.green(white), Color.blue(white))
  }

  /**
   * The front camera's hole where it falls in this row (view coordinates), or null on phones without one there.
   * The capsule and the call pill are built around it, as an iPhone's island is, so the camera never cuts
   * through what they show.
   */
  fun cameraHole(): RectF? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P || width == 0) return null
    val cut = try { rootWindowInsets?.displayCutout } catch (e: Exception) { null } ?: return null
    for (r in cut.boundingRects) {
      val f = RectF(r)
      // A hole near the middle of the top edge; not a full-width strip some phones report.
      if (f.top < height && f.bottom > 0 && f.width() < width * 0.3f && Math.abs(f.centerX() - width / 2f) < width * 0.2f) return f
    }
    return null
  }

  private fun labelWidth(live: StatusStrip.Live): Float {
    text.textSize = w(12.5f)
    text.typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL)
    return minOf(text.measureText(live.text), w(56f))
  }

  /** Left of the camera: the icon, and the text when there is a progress line; right: the rest. */
  private fun capsuleSides(live: StatusStrip.Live): Pair<Float, Float> {
    val textW = labelWidth(live)
    val tail = (if (live.count > 1) w(16f) else 0f) + w(10f)
    return if (live.progress != null) {
      Pair(w(5f) + w(16f) + w(5f) + textW + w(6f), w(6f) + w(24f) + tail)
    } else {
      Pair(w(5f) + w(16f) + w(5f), w(6f) + textW + tail)
    }
  }

  /** Where the capsule is drawn for this alert, in this row's (and the screen's) pixels. */
  fun capsuleFrame(live: StatusStrip.Live): RectF {
    val hole = cameraHole()
    val textW = labelWidth(live)
    if (hole == null) {
      val cw = w(5f) + w(16f) + w(5f) + textW + (if (live.progress != null) w(24f + 6f) else 0f) + (if (live.count > 1) w(16f) else 0f) + w(10f)
      val ch = w(StatusStrip.CAPSULE_DP)
      // Before the row is laid out (its first moment on screen), the screen's own size stands in.
      val cx = (if (width > 0) width else resources.displayMetrics.widthPixels) / 2f
      val mid = if (height > 0) height / 2f else ch / 2f
      return RectF(cx - cw / 2f, mid - ch / 2f, cx + cw / 2f, mid + ch / 2f)
    }
    val (left, right) = capsuleSides(live)
    val gapHalf = hole.width() / 2f + w(3f)
    val half = maxOf(left, right) + gapHalf
    val ch = maxOf(w(StatusStrip.CAPSULE_DP), hole.height() + w(6f))
    return RectF(hole.centerX() - half, hole.centerY() - ch / 2f, hole.centerX() + half, hole.centerY() + ch / 2f)
  }

  /** How wide the capsule is for this alert, in pixels. */
  fun capsuleWidth(live: StatusStrip.Live): Float = capsuleFrame(live).width()

  private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
  private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
    strokeJoin = Paint.Join.ROUND
  }
  private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = white }

  private fun w(dp: Float) = dp * d

  override fun onDraw(canvas: Canvas) {
    // Drawn over every app many times a second: a drawing error must never crash the launcher.
    try {
      draw(canvas, snapshot ?: return)
    } catch (e: Exception) {
    }
  }

  private fun draw(canvas: Canvas, s: StatusStrip.Snapshot) {
    val colors = barColors
    val pic = picture
    if (pic != null && !pic.isRecycled) {
      pictureRect.set(0, 0, width, height)
      canvas.drawBitmap(pic, null, pictureRect, picturePaint)
    } else if (colors == null || colors.size < 2) {
      canvas.drawColor(colors?.firstOrNull() ?: Color.BLACK)
    } else {
      val sh = shader ?: LinearGradient(0f, 0f, width.toFloat(), 0f, colors, null, Shader.TileMode.CLAMP).also { shader = it }
      bar.shader = sh
      canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), bar)
    }
    val wpx = width.toFloat()
    val mid = height / 2f

    // Clock.
    ink(0f, 0.35f)
    text.textSize = w(15f)
    text.typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL)
    text.color = white
    text.textAlign = Paint.Align.LEFT
    canvas.drawText(s.clock, w(28f), mid - (text.ascent() + text.descent()) / 2f, text)
    var clockEnd = w(28f) + text.measureText(s.clock)
    if (s.recording) {
      // A red dot with a ring: the screen is being recorded.
      fill.color = Color.rgb(255, 82, 82)
      canvas.drawCircle(clockEnd + w(10f), mid, w(5f), fill)
      line.color = Color.argb(110, 255, 82, 82)
      line.strokeWidth = w(1.2f)
      canvas.drawCircle(clockEnd + w(10f), mid, w(7.5f), line)
      clockEnd += w(20f)
    }

    val pill = StatusStrip.SHOW_CALL_PILL && s.call != "idle"
    val live = if (pill) null else s.live
    // Notification icons after the clock, as many as fit before the middle (the camera, a call or a capsule).
    run {
      val middleHalf = if (pill) w(64f) else if (live != null) capsuleWidth(live) / 2f else w(22f)
      val limit = wpx / 2f - middleHalf - w(8f)
      val size = w(15f)
      var nx = clockEnd + w(8f)
      for (icon in s.notes) {
        if (nx + size > limit) break
        val dst = RectF(nx, mid - size / 2f, nx + size, mid + size / 2f)
        canvas.save()
        val clip = Path()
        clip.addRoundRect(dst, w(4f), w(4f), Path.Direction.CW)
        canvas.clipPath(clip)
        canvas.drawBitmap(icon, null, dst, null)
        canvas.restore()
        nx += size + w(4f)
      }
    }
    if (pill) drawPill(canvas, s, wpx / 2f, mid) else if (live != null) drawCapsule(canvas, live)
    ink(0.65f, 1f)

    // Right side, most important first, as many as fit between the middle and the far edge.
    var room = wpx / 2f - (if (pill) w(64f + 8f) else if (live != null) capsuleWidth(live) / 2f + w(8f) else w(22f)) - w(36f)
    val gap = w(7f)
    var x = wpx - w(36f)
    fun place(itemWidth: Float, draw: (Float) -> Unit): Boolean {
      if (itemWidth > room) return false
      x -= itemWidth
      draw(x)
      x -= gap
      room -= itemWidth + gap
      return true
    }
    // They are drawn right to left, so the list below reads from the edge inwards.
    run {
      // iOS 27 style: a solid battery with the number cut out of it, or the percentage next to it, or neither.
      val pct = if (s.battery >= 0 && s.percentMode == 1) "${s.battery}%" else ""
      text.textSize = w(13f)
      text.typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL)
      val pctW = if (pct.isEmpty()) 0f else text.measureText(pct) + w(3f)
      place(w(35f) + pctW) { left ->
        if (pct.isNotEmpty()) {
          text.color = white
          text.textAlign = Paint.Align.LEFT
          canvas.drawText(pct, left, mid - (text.ascent() + text.descent()) / 2f, text)
        }
        drawBattery(canvas, left + pctW, mid, s)
      }
    }
    if (s.wifi) place(w(18f)) { left -> drawWifi(canvas, left, mid) }
    for (sim in s.sims) {
      val tagW = if (sim.type.isEmpty()) 0f else w(14f + 3f)
      place(w(17f) + tagW) { left ->
        var bx = left
        if (sim.type.isNotEmpty()) {
          text.textSize = w(10f)
          text.color = white
          text.textAlign = Paint.Align.LEFT
          canvas.drawText(sim.type, bx, mid + w(6.5f) - 1f, text)
          bx += tagW
        }
        drawBars(canvas, bx, mid, sim.level)
      }
    }
    if (s.bluetooth) place(w(12f)) { left -> drawBluetooth(canvas, left, mid) }
    if (s.airplane) place(w(16f)) { left ->
      text.textSize = w(14f)
      text.color = white
      text.textAlign = Paint.Align.LEFT
      canvas.drawText("✈", left, mid - (text.ascent() + text.descent()) / 2f, text)
    }
  }

  private fun drawBars(canvas: Canvas, left: Float, mid: Float, level: Int) {
    val heights = floatArrayOf(4f, 7f, 10f, 13f)
    for (i in heights.indices) {
      fill.color = if (i < level) white else dim
      val x = left + w(i * 4.5f)
      val r = RectF(x, mid + w(6.5f) - w(heights[i]), x + w(3f), mid + w(6.5f))
      canvas.drawRoundRect(r, w(1f), w(1f), fill)
    }
  }

  private fun drawWifi(canvas: Canvas, left: Float, mid: Float) {
    val cx = left + w(9f)
    val base = mid + w(5f)
    line.color = white
    line.strokeWidth = w(1.8f)
    for (r in floatArrayOf(4f, 8f, 12f)) {
      val box = RectF(cx - w(r), base - w(r), cx + w(r), base + w(r))
      canvas.drawArc(box, 225f, 90f, false, line)
    }
    fill.color = white
    canvas.drawCircle(cx, base - w(0.5f), w(1.3f), fill)
  }

  private fun drawBluetooth(canvas: Canvas, left: Float, mid: Float) {
    val p = Path()
    val x = left + w(1f)
    val y = mid - w(8f)
    p.moveTo(x, y + w(4.5f))
    p.lineTo(x + w(9f), y + w(11.5f))
    p.lineTo(x + w(4.5f), y + w(16f))
    p.lineTo(x + w(4.5f), y)
    p.lineTo(x + w(9f), y + w(4.5f))
    p.lineTo(x, y + w(11.5f))
    line.color = white
    line.strokeWidth = w(1.5f)
    canvas.drawPath(p, line)
  }

  /**
   * iOS 27's battery: a solid body, filled to the level, the rest translucent, the number (a bolt while charging) cut out
   * of it. The part of the number over the fill is the opposite colour, over the empty rest the row's colour.
   */
  private fun drawBattery(canvas: Canvas, left: Float, mid: Float, s: StatusStrip.Snapshot) {
    val bw = w(32f)
    val bh = w(17f)
    val top = mid - bh / 2f
    val pct = if (s.battery < 0) 100 else s.battery.coerceIn(0, 100)
    val plain = !s.charging && !s.saver && pct > 15
    val color = if (s.charging) Color.rgb(48, 209, 88) else if (s.saver) Color.rgb(255, 193, 7) else if (pct <= 15) Color.rgb(255, 69, 58) else white
    val dark = Color.rgb(27, 27, 31)
    // `white` is the row's ink: white on a dark strip, near-black on a light one.
    val rowIsLight = white == Color.WHITE
    val cut = if (plain) (if (rowIsLight) dark else Color.WHITE) else if (s.saver) dark else Color.WHITE
    val track = if (rowIsLight) Color.argb(102, 255, 255, 255) else Color.argb(77, 27, 27, 31)
    val body = RectF(left, top, left + bw, top + bh)
    val clip = Path()
    clip.addRoundRect(body, w(5.4f), w(5.4f), Path.Direction.CW)
    fill.color = track
    canvas.drawRoundRect(body, w(5.4f), w(5.4f), fill)
    // The nub.
    canvas.drawRoundRect(RectF(left + bw + w(1.2f), mid - w(2.7f), left + bw + w(3.4f), mid + w(2.7f)), w(1.1f), w(1.1f), fill)
    val fillRight = left + bw * pct / 100f
    canvas.save()
    canvas.clipPath(clip)
    fill.color = color
    canvas.drawRect(RectF(left, top, fillRight, top + bh), fill)
    canvas.restore()
    // The number or bolt, once in the row's colour (whole body), once in the cut colour over the fill only.
    fun mark(c: Int) {
      if (s.charging) {
        val cx = left + bw / 2f
        val bolt = Path()
        bolt.moveTo(cx + w(1.4f), mid - w(6f))
        bolt.lineTo(cx - w(3.6f), mid + w(0.7f))
        bolt.lineTo(cx - w(0.5f), mid + w(0.7f))
        bolt.lineTo(cx - w(1.4f), mid + w(6f))
        bolt.lineTo(cx + w(3.6f), mid - w(1f))
        bolt.lineTo(cx + w(0.5f), mid - w(1f))
        bolt.close()
        fill.color = c
        canvas.drawPath(bolt, fill)
      } else if (s.battery >= 0 && s.percentMode == 0) {
        text.textSize = w(11.5f)
        text.typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.BOLD)
        text.color = c
        text.textAlign = Paint.Align.CENTER
        canvas.drawText("${s.battery}", left + bw / 2f, mid - (text.ascent() + text.descent()) / 2f, text)
      }
    }
    mark(white)
    canvas.save()
    canvas.clipPath(clip)
    canvas.clipRect(RectF(left, top, fillRight, top + bh))
    mark(cut)
    canvas.restore()
  }

  /** The Live Alerts capsule: the app's icon, a short text and a thin progress line, on black. */
  private fun drawCapsule(canvas: Canvas, live: StatusStrip.Live) {
    val box = capsuleFrame(live)
    val ch = box.height()
    val mid = box.centerY()
    val hole = cameraHole()
    fill.color = Color.BLACK
    canvas.drawRoundRect(box, ch / 2f, ch / 2f, fill)
    if (hole != null) return drawAroundCamera(canvas, live, box, hole)
    var x = box.left + w(5f)
    live.icon?.let { icon ->
      val dst = RectF(x, mid - w(8f), x + w(16f), mid + w(8f))
      canvas.save()
      val clip = Path()
      clip.addRoundRect(dst, w(5f), w(5f), Path.Direction.CW)
      canvas.clipPath(clip)
      canvas.drawBitmap(icon, null, dst, null)
      canvas.restore()
    }
    x += w(16f) + w(5f)
    text.textSize = w(12.5f)
    text.color = Color.WHITE
    text.textAlign = Paint.Align.LEFT
    text.typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL)
    var label = live.text
    while (label.length > 1 && text.measureText(label) > w(56f)) label = label.dropLast(1)
    canvas.drawText(label, x, mid - (text.ascent() + text.descent()) / 2f, text)
    if (live.count > 1) {
      // How many alerts there are: a swipe to the left shows the next one.
      text.textSize = w(11f)
      text.color = Color.argb(160, 255, 255, 255)
      text.textAlign = Paint.Align.RIGHT
      canvas.drawText(live.count.toString(), box.right - w(9f), mid - (text.ascent() + text.descent()) / 2f, text)
      text.textAlign = Paint.Align.LEFT
    }
    if (live.progress != null) {
      val left = box.right - w(10f) - (if (live.count > 1) w(16f) else 0f) - w(24f)
      fill.color = Color.argb(70, 255, 255, 255)
      canvas.drawRoundRect(RectF(left, mid - w(1.5f), left + w(24f), mid + w(1.5f)), w(1.5f), w(1.5f), fill)
      fill.color = Color.rgb(48, 209, 88)
      canvas.drawRoundRect(RectF(left, mid - w(1.5f), left + w(24f) * live.progress, mid + w(1.5f)), w(1.5f), w(1.5f), fill)
    }
  }

  /** The capsule's content on both sides of the camera: nothing is drawn where the camera is. */
  private fun drawAroundCamera(canvas: Canvas, live: StatusStrip.Live, box: RectF, hole: RectF) {
    val mid = box.centerY()
    val gapHalf = hole.width() / 2f + w(3f)
    val leftEnd = hole.centerX() - gapHalf
    var x = box.left + w(5f)
    live.icon?.let { icon ->
      val dst = RectF(x, mid - w(8f), x + w(16f), mid + w(8f))
      canvas.save()
      val clip = Path()
      clip.addRoundRect(dst, w(5f), w(5f), Path.Direction.CW)
      canvas.clipPath(clip)
      canvas.drawBitmap(icon, null, dst, null)
      canvas.restore()
    }
    text.textSize = w(12.5f)
    text.color = Color.WHITE
    text.typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL)
    var label = live.text
    while (label.length > 1 && text.measureText(label) > w(56f)) label = label.dropLast(1)
    val baseline = mid - (text.ascent() + text.descent()) / 2f
    var rx = hole.centerX() + gapHalf + w(5f)
    if (live.progress != null) {
      // Text next to the camera on the left, the progress line on the right.
      text.textAlign = Paint.Align.RIGHT
      canvas.drawText(label, leftEnd - w(6f), baseline, text)
      fill.color = Color.argb(70, 255, 255, 255)
      canvas.drawRoundRect(RectF(rx, mid - w(1.5f), rx + w(24f), mid + w(1.5f)), w(1.5f), w(1.5f), fill)
      fill.color = Color.rgb(48, 209, 88)
      canvas.drawRoundRect(RectF(rx, mid - w(1.5f), rx + w(24f) * live.progress, mid + w(1.5f)), w(1.5f), w(1.5f), fill)
    } else {
      text.textAlign = Paint.Align.LEFT
      canvas.drawText(label, rx, baseline, text)
    }
    if (live.count > 1) {
      text.textSize = w(11f)
      text.color = Color.argb(160, 255, 255, 255)
      text.textAlign = Paint.Align.RIGHT
      canvas.drawText(live.count.toString(), box.right - w(9f), mid - (text.ascent() + text.descent()) / 2f, text)
    }
    text.textAlign = Paint.Align.LEFT
  }

  /** A black pill with a green handset and the call timer, in the middle where the camera is. */
  private fun drawPill(canvas: Canvas, s: StatusStrip.Snapshot, cx: Float, rowMid: Float) {
    // Around the camera when there is one there: the handset left of it, the timer right of it.
    val hole = cameraHole()
    val ph = maxOf(w(30f), (hole?.height() ?: 0f) + w(8f))
    val pw = w(128f)
    val px = hole?.centerX() ?: cx
    val py = hole?.centerY() ?: rowMid
    val mid = py
    fill.color = Color.BLACK
    val box = RectF(px - pw / 2f, py - ph / 2f, px + pw / 2f, py + ph / 2f)
    canvas.drawRoundRect(box, ph / 2f, ph / 2f, fill)
    // Handset.
    line.color = Color.rgb(48, 209, 88)
    line.strokeWidth = w(3.4f)
    val hx = box.left + w(22f)
    val arc = RectF(hx - w(6f), mid - w(6f), hx + w(6f), mid + w(6f))
    canvas.drawArc(arc, 120f, 120f, false, line)
    // Timer.
    val label = when {
      s.call == "ringing" -> "Incoming"
      s.callSince != null -> {
        val sec = ((System.currentTimeMillis() - s.callSince) / 1000).coerceAtLeast(0)
        if (sec >= 3600) "%d:%02d:%02d".format(sec / 3600, sec % 3600 / 60, sec % 60) else "%d:%02d".format(sec / 60, sec % 60)
      }
      else -> "0:00"
    }
    text.textSize = w(14f)
    text.color = Color.WHITE
    text.textAlign = Paint.Align.RIGHT
    text.typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL)
    canvas.drawText(label, box.right - w(14f), mid - (text.ascent() + text.descent()) / 2f, text)
    text.textAlign = Paint.Align.LEFT
  }
}
