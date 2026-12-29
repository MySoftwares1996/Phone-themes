package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Path
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.view.Display
import android.view.Gravity
import android.view.PixelCopy
import android.view.Window
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import android.widget.ImageView
import android.widget.Toast

/**
 * Android lets no ordinary app switch Wi-Fi, mobile data, aeroplane mode and the like. When the person presses one of
 * these in the Control Center, this opens Android's quick settings, presses that one switch and closes them again.
 * It runs only for such a press. A switch it can't find, or one that asks something first, is left open for the person.
 *
 * Android's panel is not meant to be seen: a still picture of the theme's own screen lies over it from before it
 * opens until after it has closed. Nothing here takes the picture away early.
 *
 * A phone may put a panel it opens later above the picture (seen on ColorOS), so the picture is laid again as soon as
 * the panel is there, and the press and the closing are done as fast as the panel allows.
 *
 * The picture is in two pieces with a hair's gap between them. A phone may hide a fully covered panel from the
 * accessibility service, which then cannot read the switches (seen on ColorOS).
 */
object QuickTap {
  private const val TAG = "PhoneThemes"
  private val main = Handler(Looper.getMainLooper())

  /** What each control may be called in quick settings: how a tile's name starts. */
  private val NAMES = mapOf(
    "wifi" to listOf("wi-fi", "wifi", "wlan", "internet"),
    "mobileData" to listOf("mobile data", "cellular data", "mobile network", "sim1", "sim 1", "sim2", "sim 2"),
    "bluetooth" to listOf("bluetooth"),
    "airplane" to listOf("aeroplane", "airplane", "flight mode"),
    "hotspot" to listOf("hotspot", "mobile hotspot", "personal hotspot", "portable hotspot"),
    "location" to listOf("location"),
    "batterySaver" to listOf("battery saver", "power saving", "power saver"),
    "darkMode" to listOf("dark mode", "dark theme"),
    "nfc" to listOf("nfc"),
    "nightLight" to listOf("night light", "eye comfort", "eye protection"),
    "cast" to listOf("screen cast", "screencast", "cast", "smart view"),
    "vpn" to listOf("vpn"),
    // The phone's own recorder, in place of asking to share the screen with this app.
    "record" to listOf("screen record", "screen recorder"),
  )

  private var cover: List<ImageView> = emptyList()
  /** The picture laid before, still up for the moment it takes the new one to appear. */
  private var stale: List<ImageView> = emptyList()
  private var picture: Bitmap? = null
  /** The picture is of the theme's window alone, without the status bar over it. */
  private var bare = false
  /** Laid again over Android's panel. */
  private var raised = false
  /** Quick looks while the panel is still arriving, before the slower search of its pages begins. */
  private const val EARLY_LOOKS = 8
  private const val DRAW_MS = 100L
  /** Kept bare between the two pieces, near the foot of the screen where Android's panel has nothing. */
  private const val GAP = 3
  /** By this look every page has been seen, and the first one is back: whatever goes by the name there is pressed. */
  private const val LAST_PAGE_TRY = 12

  fun press(service: AccessibilityService, id: String, screen: Window?): String {
    val names = NAMES[id] ?: return "unsupported"
    main.removeCallbacksAndMessages(null)
    // A cover from the press before has just lost its timer with the rest.
    uncover(service)
    picture(service, screen) { shot ->
      picture = shot
      raised = false
      show(service, shot)
      TopSwipe.allowSystem()
      // Opened once the picture is on the screen: a busy phone takes a few frames to draw it.
      main.postDelayed({
        if (service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_QUICK_SETTINGS)) {
          main.postDelayed({ look(service, id, names, 0, EARLY_LOOKS) }, 60)
        } else {
          uncover(service)
        }
      }, DRAW_MS)
    }
    return "ok"
  }

  /** One page along in Android's panel, over the switches and well below its sliders. */
  private fun swipe(service: AccessibilityService, forward: Boolean) {
    val screen = service.resources.displayMetrics
    val y = screen.heightPixels * 0.68f
    val path = Path().apply {
      moveTo(screen.widthPixels * (if (forward) 0.85f else 0.15f), y)
      lineTo(screen.widthPixels * (if (forward) 0.15f else 0.85f), y)
    }
    val gesture = GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, 180)).build()
    if (!service.dispatchGesture(gesture, null, null)) Log.w(TAG, "Quick tap: the page could not be swiped")
  }

  /**
   * The screen as it looks now, with the phone's own blur behind the theme's panel. A copy of the panel's window leaves
   * that blur out: the picture was darker than the screen it was laid on, which was seen as a flash.
   */
  private fun picture(service: AccessibilityService, screen: Window?, then: (Bitmap) -> Unit) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return copy(service, screen, then)
    runCatching {
      service.takeScreenshot(Display.DEFAULT_DISPLAY, service.mainExecutor, object : AccessibilityService.TakeScreenshotCallback {
        override fun onSuccess(result: AccessibilityService.ScreenshotResult) {
          val shot = runCatching {
            result.hardwareBuffer.use { Bitmap.wrapHardwareBuffer(it, result.colorSpace)?.copy(Bitmap.Config.ARGB_8888, false) }
          }.getOrNull()
          bare = false
          if (shot != null) then(shot) else copy(service, screen, then)
        }

        // Asked for twice within a moment, or not allowed: the window's own picture.
        override fun onFailure(error: Int) {
          Log.i(TAG, "Quick tap: no picture of the screen ($error)")
          copy(service, screen, then)
        }
      })
    }.onFailure { copy(service, screen, then) }
  }

  /** The theme's window as it looks now, or a plain dark sheet where Android can't give it. */
  private fun copy(service: AccessibilityService, screen: Window?, then: (Bitmap) -> Unit) {
    bare = true
    fun plain(why: String) {
      Log.w(TAG, "Quick tap: a plain cover, $why")
      val size = service.resources.displayMetrics
      // Taller than the metrics say, so that the status and navigation bars are covered too.
      then(Bitmap.createBitmap(size.widthPixels, size.heightPixels + size.heightPixels / 8, Bitmap.Config.RGB_565).apply { eraseColor(0xFF10243A.toInt()) })
    }
    val view = screen?.peekDecorView()
    if (Build.VERSION.SDK_INT < 26 || view == null || view.width <= 0 || view.height <= 0) return plain("no screen to copy")
    runCatching {
      val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
      PixelCopy.request(screen, bitmap, { result -> if (result == PixelCopy.SUCCESS) then(solid(bitmap)) else plain("copy refused $result") }, main)
    }.onFailure { plain(it.javaClass.simpleName) }
  }

  /** A see-through window's picture, laid on the panel's dark colour so that nothing under the cover shows. */
  private fun solid(shot: Bitmap): Bitmap {
    val out = Bitmap.createBitmap(shot.width, shot.height, Bitmap.Config.ARGB_8888)
    Canvas(out).apply {
      drawColor(0xFF10243A.toInt())
      drawBitmap(shot, 0f, 0f, null)
    }
    return out
  }

  /**
   * Lies over everything, Android's panel too, and takes no touches: the switches under it can still be read and
   * pressed. It never stays longer than a few seconds, whatever happens.
   */
  private fun show(service: AccessibilityService, shot: Bitmap) {
    // What is up now stays until the new one is drawn, so nothing shows between them.
    stale = stale + cover
    cover = emptyList()
    // Long enough for a busy phone to have drawn the new one; the two are the same picture.
    main.postDelayed({ remove(service, stale); stale = emptyList() }, 500)
    runCatching {
      val cut = shot.height * 93 / 100
      for ((top, height) in listOf(0 to cut, cut + GAP to shot.height - cut - GAP)) {
        val view = ImageView(service).apply {
          setImageBitmap(Bitmap.createBitmap(shot, 0, top, shot.width, height))
          scaleType = ImageView.ScaleType.FIT_XY
        }
        val params = WindowManager.LayoutParams(
          shot.width, height,
          WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
          WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
          PixelFormat.OPAQUE,
        )
        params.gravity = Gravity.TOP or Gravity.START
        params.y = top
        params.windowAnimations = 0
        if (Build.VERSION.SDK_INT >= 30) {
          params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
          params.fitInsetsTypes = 0
        }
        service.getSystemService(WindowManager::class.java).addView(view, params)
        cover = cover + view
      }
      Log.i(TAG, "Quick tap: covered, ${shot.width}x${shot.height}")
      runCatching { OwnScreens.strip?.freeze(true, bare) }
      main.postDelayed({ uncover(service) }, 8000)
    }.onFailure { Log.w(TAG, "Quick tap: no cover: ${it.javaClass.simpleName}") }
  }

  private fun uncover(service: AccessibilityService) {
    val views = stale + cover
    stale = emptyList()
    cover = emptyList()
    remove(service, views)
    if (views.isNotEmpty()) runCatching { OwnScreens.strip?.freeze(false) }
  }

  private fun remove(service: AccessibilityService, views: List<ImageView>) =
    views.forEach { view -> runCatching { service.getSystemService(WindowManager::class.java).removeView(view) } }

  /** Lays the picture again, over a panel that came up above it, and notes for the problem report what is on top. */
  private fun raise(service: AccessibilityService) {
    val shot = picture ?: return
    if (raised || cover.isEmpty()) return
    raised = true
    show(service, shot)
    main.postDelayed({
      // type:layer, the highest layer on top. Type 4 is this cover, 3 the system's. Nothing is asked of the windows
      // themselves: that can take seconds, with the panel waiting.
      val windows = service.windows.joinToString(" ") { "${it.type}:${it.layer}" }
      Log.w(TAG, "Quick tap: windows $windows")
    }, 150)
  }

  private fun look(service: AccessibilityService, id: String, names: List<String>, tries: Int, early: Int = 0) {
    runCatching {
      TopSwipe.allowSystem()
      if (!raised && roots(service).isNotEmpty()) raise(service)
      // In aeroplane mode the Internet tile says "Aeroplane mode" too, and only the real switch shows as on. It may be on
      // a further page, so one that shows as off is passed over until the pages have been looked through.
      val tile = find(service, names)?.takeUnless { id == "airplane" && tries < LAST_PAGE_TRY && airplaneOn(service) && !it.isChecked }
      if (tile != null && tile.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
        // For the problem report: what was pressed, when a press brings up a page instead of switching.
        Log.w(TAG, "Quick tap: pressed ${nameOf(tile, 0)?.take(24)} (${tile.className}, checkable ${tile.isCheckable})")
        main.postDelayed({ finish(service) }, 150)
      } else if (early > 0) {
        main.postDelayed({ look(service, id, names, tries, early - 1) }, 50)
      } else if (tries > 2 && !open(service)) {
        // Closed by the person: nothing more is pressed or said.
        uncover(service)
        return
      } else if (tries < 16) {
        if (tries == 8 && nodes(service).none()) Log.w(TAG, "Quick tap: nothing of Android's panel can be read")
        // Not there yet, or on a further page of switches. Never a slider: scrolling one would change its value.
        if (tries == 3) {
          nodes(service).filter { it.isScrollable && it.rangeInfo == null }.toList()
            .forEach { it.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD) }
        }
        // Where scrolling moves no page, a swipe does: to the next page, and later back, as the panel may have
        // been left on the second one.
        if (tries == 6) swipe(service, forward = true)
        if (tries == LAST_PAGE_TRY - 1) swipe(service, forward = false)
        main.postDelayed({ look(service, id, names, tries + 1) }, 250)
      } else {
        // Written where the problem report picks it up, with what the switches here are called.
        val seen = nodes(service).filter { it.isClickable && it.isVisibleToUser }.mapNotNull { nameOf(it, 0)?.take(24) }
        Log.w(TAG, "Quick tap: no switch called ${names.first()} among: ${seen.take(30).joinToString(" | ")}")
        // Android's panel is not left standing in front of the theme's.
        finish(service)
        if (id == "record") {
          // No recorder switch: the app's own recorder, which Android asks about first.
          runCatching { service.startActivity(Intent(service, RecordConsentActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
        } else {
          // Said, so that it does not look like a press that did nothing.
          Toast.makeText(service, "Switch not found here. Add it to the phone's quick settings.", Toast.LENGTH_SHORT).show()
        }
      }
    }.onFailure {
      uncover(service)
      Log.w(TAG, "Quick tap failed: ${it.javaClass.simpleName}")
    }
  }

  private fun airplaneOn(service: AccessibilityService) =
    Settings.Global.getInt(service.contentResolver, Settings.Global.AIRPLANE_MODE_ON, 0) == 1

  /** Whether Android's panel still covers the screen. */
  private fun open(service: AccessibilityService): Boolean = roots(service).any { root ->
    val bounds = android.graphics.Rect().also { root.getBoundsInScreen(it) }
    bounds.height() > service.resources.displayMetrics.heightPixels / 2
  }

  /**
   * What can be read of Android's own windows. The one in front is asked for by itself too: it stays readable where
   * the list of windows leaves out a covered one.
   */
  private fun roots(service: AccessibilityService): List<AccessibilityNodeInfo> =
    // Not the cover's own windows: asking this app about itself only holds up the press.
    (service.windows.filter { it.type != AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY }.mapNotNull { it.root } + listOfNotNull(service.rootInActiveWindow))
      .filter { it.packageName?.contains("systemui") == true }
      .distinctBy { it.windowId }

  /**
   * Closed again, whatever the switch is called by now (Wi-Fi takes the network's name once on). A question it
   * brought up is a window of its own and stays for the person.
   */
  private fun finish(service: AccessibilityService) {
    runCatching {
      // Uncovered once Android's panel has slid away; a question the switch asked is then there to answer.
      main.postDelayed({ uncover(service) }, 700)
      // Android 12 and later: putting away a panel that is already shut does nothing, so there is no need to look.
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S && !open(service)) return
      service.performGlobalAction(
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) AccessibilityService.GLOBAL_ACTION_DISMISS_NOTIFICATION_SHADE
        else AccessibilityService.GLOBAL_ACTION_BACK,
      )
      TopSwipe.stopAllowingSystem()
    }
  }

  /**
   * The thing to press for the tile with one of these names, in Android's own panel. A tile is known by its own name,
   * not by any line on it: in aeroplane mode the Internet tile says "Aeroplane mode" too.
   */
  private fun find(service: AccessibilityService, names: List<String>): AccessibilityNodeInfo? {
    val matches = nodes(service).filter { node ->
      val name = if (node.isVisibleToUser && node.isClickable && node.viewIdResourceName?.contains("privacy") != true) nameOf(node, 0) else null
      name != null && name.length < 60 && names.any { name.startsWith(it) }
    }.toList()
    // In aeroplane mode the Internet tile, which comes first, goes by the same name and only asks a question. The
    // real switch is one that says it is a switch, and failing that the later tile.
    val best = matches.lastOrNull { it.isCheckable && it.className?.contains("Switch") == true } ?: matches.lastOrNull()
    if (matches.size > 1) Log.i(TAG, "Quick tap: ${matches.size} called ${names.first()}: " + matches.joinToString { "${nameOf(it, 0)}/${it.className}/${it.isCheckable}" })
    return best
  }

  /** Its description, or else the first words on it. */
  private fun nameOf(node: AccessibilityNodeInfo, depth: Int): String? {
    val said = node.contentDescription?.toString()?.takeIf { it.isNotBlank() } ?: node.text?.toString()?.takeIf { it.isNotBlank() }
    if (said != null) return said.trim().lowercase()
    if (depth < 4) for (i in 0 until node.childCount) node.getChild(i)?.let { child -> nameOf(child, depth + 1)?.let { return it } }
    return null
  }

  private fun nodes(service: AccessibilityService): Sequence<AccessibilityNodeInfo> = sequence {
    val queue = ArrayDeque<AccessibilityNodeInfo>()
    queue.addAll(roots(service))
    var seen = 0
    while (queue.isNotEmpty() && seen++ < 1500) {
      val node = queue.removeFirst()
      yield(node)
      for (i in 0 until node.childCount) node.getChild(i)?.let { queue.add(it) }
    }
  }
}
