package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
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
import java.util.concurrent.Executors
import kotlin.math.max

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
 * The picture leaves a hair's gap at the edge of the screen. A phone may hide a fully covered panel from the
 * accessibility service, which then cannot read the switches (seen on ColorOS).
 */
object QuickTap {
  private const val TAG = "PhoneThemes"
  private val main = Handler(Looper.getMainLooper())
  /** Where Android's panel is read and pressed. The picture and all else that is drawn belongs to [main]. */
  private val eyes by lazy { Executors.newSingleThreadExecutor() }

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
  /** Android's panel was there: gone after that, the person closed it. A busy phone opens it late. */
  private var opened = false
  /** Quick looks while the panel is still arriving, before the slower search of its pages begins. */
  private const val EARLY_LOOKS = 8
  private const val DRAW_MS = 100L
  private const val LIT_MS = 110L
  /** Kept bare: at the left edge of the screen, where a hair of the panel is not noticed. */
  private const val EDGE = 2
  /** The same as a line across, near the foot, where Android's panel has nothing: only if the edge is not enough. */
  private const val GAP = 3
  private var across = false
  /** Lies in the gap, or it is seen as a line across the screen: Android can see through it, if only just. */
  private var thread: ImageView? = null
  /** This phone hides its panel from the service even then: the gap stays bare. */
  private var bareGap = false
  /** So long after that it has surely slid away, where it is no more; and so long it may take for it. */
  private const val SLID_MS = 560L
  private const val SLIDES_MS = 340L
  /** How often the panel is asked to close. */
  private const val CLOSES = 5
  /** So many presses are remembered while one is being done. */
  private const val MOST_WAITING = 4
  /** Android has given its picture of the screen by then, or the window's own is taken. */
  private const val ANSWER_MS = 3000L
  /** So long after its last step a press is taken for lost, and longer on a very slow phone (`patience`). A busy phone may need long for all of them. */
  private const val LOST_MS = 8000L
  /** So long at most one look goes through the panel piece by piece: well before the press is taken for lost. */
  private const val READ_MS = 5000L
  /** By this look every page has been seen, and the first one is back: whatever goes by the name there is pressed. */
  private const val LAST_PAGE_TRY = 12

  /** Presses are heard here: what is done for one of them is on [main], and taken back there. */
  private val asks = Handler(Looper.getMainLooper())

  /**
   * One is being pressed. The next has to wait: Android's panel is still open under the picture then, and would be seen as
   * that is taken away, or stand in the new one.
   */
  @Volatile var busy = false
    private set
  private val waiting = ArrayDeque<() -> Unit>()

  /** The mark of what is to be done if a press gets lost. */
  private val LOST = Any()

  /** Counts the presses: what comes too late for one is not for the next. */
  @Volatile private var turn = 0

  /** Hears once whether the switch was found and pressed, and says itself what is to be said then. */
  private var told: ((Boolean) -> Unit)? = null
  private fun tell(pressed: Boolean) {
    val hears = told
    told = null
    hears?.invoke(pressed)
  }

  /** The panel was opened a second time for this press, having gone by itself. */
  private var again = false
  /** So many looks in a row found it gone. */
  private var away = 0
  /**
   * The windows of Android's panel, as they were when the switch was pressed: none before that. A question that a switch asks
   * ("Start recording?") comes in a window of its own, often as large as the screen. It is for the person: taken for the
   * panel, it was closed again at once.
   */
  @Volatile private var panels = emptySet<Int>()
  private fun isPanel(window: Int) = panels.isEmpty() || window in panels

  /** Such a question of the last switch pressed is there to be answered: nothing else is to open over it. */
  fun asking(): Boolean = panels.isNotEmpty() && runCatching {
    LockScreenService.instance?.windows.orEmpty().any { it.type == AccessibilityWindowInfo.TYPE_SYSTEM && it.isFocused && !isPanel(it.id) }
  }.getOrDefault(false)
  /** For the problem report: when this press was heard, and how long its steps took, in ms. */
  private var heardAt = 0L
  private var steps = ""
  private fun step(name: String) { steps += " $name ${SystemClock.uptimeMillis() - heardAt}" }
  /** When the panel was asked to close. */
  private var closedAt = 0L

  fun press(service: AccessibilityService, id: String, screen: Window?, then: ((Boolean) -> Unit)? = null): String {
    val names = NAMES[id] ?: return "unsupported"
    fun go() {
      told = then
      start(service, id, names, screen)
    }
    asks.post {
      if (!busy) go() else if (waiting.size < MOST_WAITING) waiting.addLast(::go) else then?.invoke(false)
    }
    return "ok"
  }

  private fun start(service: AccessibilityService, id: String, names: List<String>, screen: Window?) {
    busy = true
    heardAt = SystemClock.uptimeMillis()
    steps = ""
    // JavaScript asks on a thread of its own, and windows belong to the main one. The button is lit already: a moment
    // later it is so in the picture too, which is all there is to be seen until the phone has done it.
    main.removeCallbacksAndMessages(null)
    main.postDelayed({ begin(service, id, names, screen) }, LIT_MS)
  }

  private fun begin(service: AccessibilityService, id: String, names: List<String>, screen: Window?) {
    // A cover from the press before has just lost its timer with the rest.
    uncover(service)
    val at = ++turn
    var answered = false
    fun go(shot: Bitmap) {
      if (answered || at != turn) return
      answered = true
      step("picture")
      picture = shot
      raised = false
      opened = false
      again = false
      away = 0
      panels = emptySet()
      show(service, shot)
      TopSwipe.allowSystem()
      // Opened once the picture is on the screen: a busy phone takes a few frames to draw it.
      main.postDelayed({
        if (service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_QUICK_SETTINGS)) {
          main.postDelayed({ look(service, id, names, 0, EARLY_LOOKS) }, 60)
        } else {
          end(service)
        }
        goesOn(service)
      }, DRAW_MS)
      goesOn(service)
    }
    goesOn(service, ANSWER_MS + LOST_MS)
    main.postDelayed({ if (!answered && at == turn) copy(service, screen, ::go) }, ANSWER_MS)
    picture(service, screen, ::go)
  }

  /** One step further. Should the next one never come, the picture is not to stay, nor the next press to wait, for ever. */
  private fun goesOn(service: AccessibilityService, most: Long = LOST_MS) {
    // Over already: there is nothing to wait for.
    if (!busy) return
    main.removeCallbacksAndMessages(LOST)
    main.postAtTime({
      Log.w(TAG, "Quick tap: given up")
      // Android's panel is not left standing in front of the theme's.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) runCatching { service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_DISMISS_NOTIFICATION_SHADE) }
      // Said, unless the switch was pressed already or whoever asked says it: the button would only seem to do nothing.
      if (" pressed" !in steps && told == null) runCatching { Toast.makeText(service, "Your phone didn’t answer in time. Please try again.", Toast.LENGTH_LONG).show() }
      end(service)
    }, LOST, SystemClock.uptimeMillis() + (most * RecentList.tune(service).optDouble("patience", 1.0)).toLong())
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
            result.hardwareBuffer.use { Bitmap.wrapHardwareBuffer(it, result.colorSpace)?.let(ExtraDim::clear)?.copy(Bitmap.Config.ARGB_8888, false) }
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
      val gap = if (across) Rect(0, cut, shot.width, cut + GAP) else Rect(0, 0, EDGE, shot.height)
      val pieces = if (across) listOf(Rect(0, 0, shot.width, cut), Rect(0, cut + GAP, shot.width, shot.height)) else listOf(Rect(EDGE, 0, shot.width, shot.height))
      for (piece in pieces + listOfNotNull(gap.takeUnless { bareGap })) {
        val view = ImageView(service).apply {
          setImageBitmap(Bitmap.createBitmap(shot, piece.left, piece.top, piece.width(), piece.height()))
          scaleType = ImageView.ScaleType.FIT_XY
        }
        val params = WindowManager.LayoutParams(
          piece.width(), piece.height(),
          WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
          WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
          PixelFormat.OPAQUE,
        )
        params.gravity = Gravity.TOP or Gravity.START
        params.x = piece.left
        params.y = piece.top
        params.windowAnimations = 0
        if (Build.VERSION.SDK_INT >= 30) {
          params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
          params.fitInsetsTypes = 0
        }
        if (piece == gap) {
          params.format = PixelFormat.TRANSLUCENT
          params.alpha = 0.98f
          thread = view
        }
        service.getSystemService(WindowManager::class.java).addView(view, params)
        cover = cover + view
      }
      ExtraDim.over()
      Log.i(TAG, "Quick tap: covered, ${shot.width}x${shot.height}")
      runCatching { OwnScreens.strip?.freeze(true, bare) }
    }.onFailure { Log.w(TAG, "Quick tap: no cover: ${it.javaClass.simpleName}") }
  }

  /** Done, or given up: the picture goes, and the next press has its turn. */
  private fun end(service: AccessibilityService) {
    turn++
    // No step of this one is left to be done without its picture.
    main.removeCallbacksAndMessages(null)
    uncover(service)
    TopSwipe.stopAllowingSystem()
    busy = false
    tell(false)
    asks.post { if (!busy) waiting.removeFirstOrNull()?.invoke() }
  }

  private fun uncover(service: AccessibilityService) {
    val views = stale + cover
    stale = emptyList()
    cover = emptyList()
    thread = null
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

  /** What one look at Android's panel has told. */
  private class Seen(val there: Boolean, val up: Boolean, val pressed: Boolean, val empty: Boolean)

  /**
   * Asked on [eyes], and [then] done here with the answer; not at all once the press is over or given up. The windows answer
   * for themselves, and on a busy phone each of the many questions can take long: nothing of the launcher was drawn then.
   */
  private fun <T> ask(service: AccessibilityService, question: (at: Int) -> T, then: (T) -> Unit) {
    val at = turn
    eyes.execute {
      if (at != turn) return@execute
      val answer = runCatching { question(at) }
      main.post {
        if (at != turn || !busy) return@post
        runCatching { then(answer.getOrThrow()) }.onFailure {
          end(service)
          Log.w(TAG, "Quick tap failed: ${it.javaClass.simpleName}")
        }
      }
    }
  }

  private fun look(service: AccessibilityService, id: String, names: List<String>, tries: Int, early: Int = 0) {
    TopSwipe.allowSystem()
    ask(service, { at -> read(service, id, names, tries, early, at) }) { seen ->
      looked(service, id, names, tries, early, seen)
      goesOn(service)
    }
    goesOn(service)
  }

  /** On [eyes]: is the panel there, and the switch in it? Then it is pressed at once, while it is where it was seen. */
  private fun read(service: AccessibilityService, id: String, names: List<String>, tries: Int, early: Int, at: Int): Seen {
    val panel = roots(service)
    // The picture goes over the panel as soon as that is there, before the switch is looked for.
    if (panel.isNotEmpty()) main.post { if (at == turn && busy) raise(service) }
    // In aeroplane mode the Internet tile says "Aeroplane mode" too, and only the real switch shows as on. It may be on
    // a further page, so one that shows as off is passed over until the pages have been looked through.
    val lit = id == "airplane" && airplaneOn(service)
    val found = find(panel, names, early == 0 || early % 4 == 0, lit)
    val tile = found?.takeUnless { lit && tries < LAST_PAGE_TRY && !it.isChecked }
    if (tile != null && at == turn) panels = panel.mapTo(HashSet()) { it.windowId }
    val pressed = tile != null && at == turn && tile.performAction(AccessibilityNodeInfo.ACTION_CLICK)
    // For the problem report: what was pressed, when a press brings up a page instead of switching.
    if (pressed) Log.w(TAG, "Quick tap: pressed ${nameOf(tile!!, 0)?.take(24)} (${tile.className}, checkable ${tile.isCheckable})")
    return Seen(panel.isNotEmpty(), early == 0 && covers(service, panel), pressed, tries == 8 && nodes(panel).none())
  }

  private fun looked(service: AccessibilityService, id: String, names: List<String>, tries: Int, early: Int, seen: Seen) {
    thread?.takeIf { early in 1..EARLY_LOOKS / 2 && !seen.there }?.let {
      Log.w(TAG, "Quick tap: the panel is only read through a bare gap")
      bareGap = true
      thread = null
      cover = cover - it
      remove(service, listOf(it))
    }
    if (bareGap && !across && early == 0 && tries == 1 && !seen.there) {
      Log.w(TAG, "Quick tap: the panel is only read through a line across")
      across = true
      picture?.let { show(service, it) }
    }
    if (seen.there && " panel" !in steps) step("panel")
    if (seen.up) opened = true
    away = if (seen.up || !opened || early > 0) 0 else away + 1
    if (seen.pressed) {
      step("pressed")
      tell(true)
      main.postDelayed({ finish(service) }, 150)
    } else if (early > 0) {
      main.postDelayed({ look(service, id, names, tries, early - 1) }, 50)
    } else if (tries > 2 && away >= 2) {
      if (again) {
        // Closed by the person: nothing more is pressed or said.
        Log.w(TAG, "Quick tap: the panel went away, ${names.first()} was not pressed")
        finish(service)
        return
      }
      // Gone after half a second by itself, or only out of sight under the picture (the owner's film of 30 Dec: the panel came
      // and went, nothing was pressed and nothing was said). Once more, with the gap left bare so that it can be read.
      Log.w(TAG, "Quick tap: the panel is opened once more")
      again = true
      away = 0
      opened = false
      bareGap = true
      thread?.let { cover = cover - it; remove(service, listOf(it)) }
      thread = null
      service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_QUICK_SETTINGS)
      main.postDelayed({ look(service, id, names, 0, EARLY_LOOKS) }, 120)
    } else if (tries < 16) {
      if (seen.empty) Log.w(TAG, "Quick tap: nothing of Android's panel can be read")
      // Not there yet, or on a further page of switches. Never a slider: scrolling one would change its value.
      if (tries == 3) ask(service, { at ->
        nodes(roots(service)).filter { it.isScrollable && it.rangeInfo == null }.toList()
          .forEach { if (at == turn) it.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD) }
      }) {}
      // Where scrolling moves no page, a swipe does: to the next page, and later back, as the panel may have
      // been left on the second one.
      if (tries == 6) swipe(service, forward = true)
      if (tries == LAST_PAGE_TRY - 1) swipe(service, forward = false)
      main.postDelayed({ look(service, id, names, tries + 1) }, 250)
    } else {
      // Written where the problem report picks it up, with what the switches here are called.
      ask(service, { nodes(roots(service)).filter { it.isClickable && it.isVisibleToUser }.mapNotNull { nameOf(it, 0)?.take(24) }.take(30).toList() }) { all ->
        Log.w(TAG, "Quick tap: no switch called ${names.first()} among: ${all.joinToString(" | ")}")
        // Android's panel is not left standing in front of the theme's.
        finish(service)
        if (told != null) return@ask tell(false)
        // Said, so that it does not look like a press that did nothing.
        Toast.makeText(service, if (id == "record") "Add “Screen recording” to the phone’s quick settings first." else "Switch not found here. Add it to the phone's quick settings.", Toast.LENGTH_LONG).show()
      }
    }
  }

  private fun airplaneOn(service: AccessibilityService) =
    Settings.Global.getInt(service.contentResolver, Settings.Global.AIRPLANE_MODE_ON, 0) == 1

  /** Whether Android's panel still covers the screen. */
  private fun covers(service: AccessibilityService, panel: List<AccessibilityNodeInfo>): Boolean = panel.any { root ->
    val bounds = android.graphics.Rect().also { root.getBoundsInScreen(it) }
    isPanel(root.windowId) && bounds.height() > service.resources.displayMetrics.heightPixels / 2
  }

  /**
   * What can be read of Android's own windows. The one in front is asked for by itself too: it stays readable where
   * the list of windows leaves out a covered one. This and all that reads them is for [eyes] only.
   */
  private fun roots(service: AccessibilityService): List<AccessibilityNodeInfo> =
    // Not the cover's own windows: asking this app about itself only holds up the press.
    (service.windows.filter { it.type != AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY }.mapNotNull { it.root } + listOfNotNull(service.rootInActiveWindow))
      .filter { it.packageName?.contains("systemui") == true }
      .distinctBy { it.windowId }

  /**
   * Closed again, whatever the switch is called by now (Wi-Fi takes the network's name once on). A question it
   * brought up is a window of its own and stays for the person. A phone may not listen while its panel still tells what
   * the switch did (seen on ColorOS with the hotspot): it is asked again until the panel has gone, under the picture.
   */
  private fun finish(service: AccessibilityService, asked: Int = 0) {
    // Putting away a panel that is already shut does nothing: the first time that is asked without looking.
    if (asked == 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      runCatching { putAway(service, 0, up = true, holds = false) }.onFailure { end(service) }
    } else ask(service, { covers(service, roots(service)) to (asked >= 2 && asked % 2 == 0 && holds(service)) }) { (up, holds) ->
      putAway(service, asked, up, holds)
      goesOn(service)
    }
    goesOn(service)
  }

  private fun putAway(service: AccessibilityService, asked: Int, up: Boolean, holds: Boolean) {
    if (asked > 0 && (!up || asked >= CLOSES)) {
      // Uncovered once Android's panel has slid away; a question the switch asked is then there to answer.
      step("shut")
      Log.w(TAG, "Quick tap:$steps ms")
      main.postDelayed({ end(service) }, if (up) 0L else max(200L, closedAt + SLID_MS - SystemClock.uptimeMillis()))
      if (asked > 1) Log.w(TAG, "Quick tap: the panel ${if (up) "stays open" else "closed at the $asked. time of asking"}")
      return
    }
    if (asked == 0) closedAt = SystemClock.uptimeMillis()
    // Still on its way: looked at again before it is asked once more.
    else if (asked == 1 && SystemClock.uptimeMillis() - closedAt < SLIDES_MS) { main.postDelayed({ finish(service, asked) }, 50); return }
    TopSwipe.allowSystem()
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
      if (up) service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
    } else if (holds) {
      // Only while the panel is the one that hears it: a page of the launcher would close itself.
      service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
    } else {
      service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_DISMISS_NOTIFICATION_SHADE)
    }
    main.postDelayed({ finish(service, asked + 1) }, if (asked == 0) 180 else 420)
  }

  /** Whether Android's panel has the say, over everything else. */
  private fun holds(service: AccessibilityService): Boolean = service.windows.any { w ->
    val at = android.graphics.Rect().also { w.getBoundsInScreen(it) }
    w.type == AccessibilityWindowInfo.TYPE_SYSTEM && w.isFocused && isPanel(w.id) && at.height() > service.resources.displayMetrics.heightPixels / 2 && w.root?.packageName?.contains("systemui") == true
  }

  /**
   * The thing to press for the tile with one of these names, in Android's own panel. A tile is known by its own name,
   * not by any line on it: in aeroplane mode the Internet tile says "Aeroplane mode" too.
   */
  private fun find(panel: List<AccessibilityNodeInfo>, names: List<String>, thorough: Boolean, lit: Boolean): AccessibilityNodeInfo? {
    fun fits(node: AccessibilityNodeInfo): Boolean {
      val name = if (node.isVisibleToUser && node.isClickable && node.viewIdResourceName?.contains("privacy") != true) nameOf(node, 0) else null
      return name != null && name.length < 60 && names.any { name.startsWith(it) }
    }
    val matches = called(panel, names).filter(::fits).ifEmpty { if (thorough) nodes(panel).filter(::fits).toList() else emptyList() }
    // In aeroplane mode the Internet tile, which comes first, goes by the same name and only asks a question. The
    // real switch is one that says it is a switch, and failing that the later tile.
    val switches = matches.filter { it.isCheckable && it.className?.contains("Switch") == true }
    // Read anew: a panel that is just opening may still tell how the switch stood when it was last seen.
    if (lit) switches.forEach { runCatching { it.refresh() } }
    val best = switches.takeIf { lit }?.lastOrNull { it.isChecked } ?: switches.lastOrNull() ?: matches.lastOrNull()
    if (matches.size > 1) Log.i(TAG, "Quick tap: ${matches.size} called ${names.first()}: " + matches.joinToString { "${nameOf(it, 0)}/${it.className}/${it.isCheckable}/${it.isChecked}" })
    return best
  }

  /** Asked for by their words: one question to the phone, where looking at each thing on its panel takes hundreds. */
  private fun called(panel: List<AccessibilityNodeInfo>, names: List<String>): List<AccessibilityNodeInfo> =
    panel.flatMap { root -> names.flatMap { root.findAccessibilityNodeInfosByText(it).orEmpty() } }
      .mapNotNull { node -> generateSequence(node) { it.parent }.take(5).firstOrNull { it.isClickable } }.distinct()

  /** Its description, or else the first words on it. */
  private fun nameOf(node: AccessibilityNodeInfo, depth: Int): String? {
    val said = node.contentDescription?.toString()?.takeIf { it.isNotBlank() } ?: node.text?.toString()?.takeIf { it.isNotBlank() }
    if (said != null) return said.trim().lowercase()
    if (depth < 4) for (i in 0 until node.childCount) node.getChild(i)?.let { child -> nameOf(child, depth + 1)?.let { return it } }
    return null
  }

  private fun nodes(panel: List<AccessibilityNodeInfo>): Sequence<AccessibilityNodeInfo> = sequence {
    val queue = ArrayDeque(panel)
    var seen = 0
    val until = SystemClock.uptimeMillis() + READ_MS
    while (queue.isNotEmpty() && seen++ < 1500 && SystemClock.uptimeMillis() < until) {
      val node = queue.removeFirst()
      yield(node)
      for (i in 0 until node.childCount) node.getChild(i)?.let { queue.add(it) }
    }
  }
}
