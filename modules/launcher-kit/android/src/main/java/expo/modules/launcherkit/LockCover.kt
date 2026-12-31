package expo.modules.launcherkit

import android.content.Context
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.GradientDrawable
import android.hardware.display.DisplayManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.Display
import android.view.View
import android.view.WindowManager
import java.util.concurrent.Executors

/**
 * The lock screen's own wallpaper over everything, for as long as the launcher's lock screen is not there yet. Android lets no
 * app switch its secure lock off, and shows it whenever the phone is woken before ours has come up (the owner's film of
 * 30 Dec: off and on again within a second). This lies over it, takes no touches, and goes softly once ours is drawn.
 *
 * Android's own message that the screen went off comes late on a busy phone, there after the phone had been woken again. The
 * display itself is listened to, which tells at once.
 */
internal class LockCover(private val service: LockScreenService, private val turned: (dark: Boolean) -> Unit) {
  private val main = Handler(Looper.getMainLooper())
  private val displays = service.getSystemService(DisplayManager::class.java)
  private val display: Display? get() = displays?.getDisplay(Display.DEFAULT_DISPLAY)
  private var view: View? = null
  private var goes = false
  private var since = 0L
  /** Since when the phone is awake with this on it, when what lies under it is asked for next, and when ours last did not come. */
  private var litAt = 0L
  private var askAt = 0L
  private var failedAt = 0L
  private var state = Display.STATE_UNKNOWN

  private val listener = object : DisplayManager.DisplayListener {
    override fun onDisplayAdded(id: Int) {}
    override fun onDisplayRemoved(id: Int) {}
    override fun onDisplayChanged(id: Int) {
      if (id != Display.DEFAULT_DISPLAY) return
      val now = display?.state ?: return
      if (now == state) return
      state = now
      // Dark at the ear in a call, the phone stays awake; and the always-on picture may use the lit display.
      val awake = awake()
      if (now == Display.STATE_ON && awake) turned(false) else if (now != Display.STATE_ON && !awake) turned(true)
      see()
    }
  }

  fun start() {
    state = display?.state ?: Display.STATE_UNKNOWN
    runCatching { displays?.registerDisplayListener(listener, main) }
    ready(service)
  }

  fun stop() {
    runCatching { displays?.unregisterDisplayListener(listener) }
    main.removeCallbacks(late)
    remove()
  }

  private fun awake() = LockScreenActivity.awake(service)

  /** The screen has gone off. With ours drawn already there is nothing to hide. */
  fun dark() {
    main.removeCallbacks(late)
    if (!LockScreenActivity.settled && LockScreenActivity.wanted(service)) put()
  }

  /** The phone is woken. Ours is there as a rule, or comes in this very moment. */
  fun lit() {
    main.removeCallbacks(late)
    if (view != null) return see()
    if (LockScreenActivity.settled) main.postDelayed(late, COMES_MS) else if (hides()) put()
  }

  private val late = Runnable {
    if (view != null || !hides()) return@Runnable
    // The camera or an alarm may have been what woke the phone.
    LockScreenActivity.look(service) { other -> if (!other && view == null && hides()) put() }
  }

  private fun hides() = awake() && LockScreenActivity.locked(service) && !LockScreenActivity.up && !LockScreenActivity.unlocks &&
    !Ringing.on && LockScreenActivity.wanted(service)

  fun put() {
    if (view != null && !goes) return
    if (failedAt != 0L && SystemClock.uptimeMillis() - failedAt < REST_MS) return
    remove()
    runCatching {
      val made = View(service)
      made.background = picture?.let { BitmapDrawable(service.resources, it).apply { isFilterBitmap = true } }
        ?: GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, RecentsOverride.colours(service))
      val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
          WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
        // Not solid: it fades.
        PixelFormat.TRANSLUCENT,
      )
      params.windowAnimations = 0
      params.title = "PhoneThemesLock"
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
        params.fitInsetsTypes = 0
      }
      since = SystemClock.uptimeMillis()
      litAt = 0L
      askAt = 0L
      goes = false
      view = made
      see()
      windows().addView(made, params)
      // The time and the battery go on above it.
      OwnScreens.strip?.over()
      ExtraDim.over()
      main.postDelayed(tick, TICK_MS)
    }.onFailure {
      view = null
      Log.w(TAG, "Lock screen not covered: ${it.javaClass.simpleName}")
    }
  }

  /** Not over the always-on picture, which is part of the dark screen. */
  private fun see() {
    val now = display?.state
    view?.visibility = if (now == Display.STATE_OFF || (now == Display.STATE_ON && awake())) View.VISIBLE else View.INVISIBLE
  }

  private val tick = object : Runnable {
    override fun run() {
      if (view == null || goes) return
      val now = SystemClock.uptimeMillis()
      val on = awake()
      if (!on) litAt = 0L else if (litAt == 0L) litAt = now
      see()
      when {
        !LockScreenActivity.wanted(service) || Ringing.on -> remove()
        // Dark: gone as soon as ours has had the time to come up behind it, or does not come at all.
        !on -> if (LockScreenActivity.settled || now - since > DARK_MS) return remove()
        LockScreenActivity.up || LockScreenActivity.unlocks || !LockScreenActivity.locked(service) -> {
          if (LockScreenActivity.up) failedAt = 0L
          away()
        }
        now - litAt > MOST_MS -> {
          Log.w(TAG, "Lock screen did not come, the phone's own is let through")
          failedAt = now
          away()
        }
        // The camera, or the phone's own page for the PIN.
        now - litAt > ASKS_MS && now > askAt -> {
          askAt = now + ASKS_MS
          LockScreenActivity.look(service) { other -> if (other) away() }
        }
      }
      if (view != null && !goes) main.postDelayed(this, TICK_MS)
    }
  }

  /** Softly: what comes after it is under it by now. */
  fun away() {
    val v = view ?: return
    if (goes) return
    goes = true
    main.removeCallbacks(tick)
    if (litAt != 0L) Log.w(TAG, "Lock screen: covered for ${SystemClock.uptimeMillis() - litAt} ms")
    v.animate().alpha(0f).setDuration(FADE_MS).withEndAction { if (view === v) remove() }
    // Should the fade never end (animations are off with the screen), it is taken away all the same.
    main.postDelayed({ if (view === v) remove() }, FADE_MS * 3)
  }

  private fun remove() {
    main.removeCallbacks(tick)
    goes = false
    view?.let { v -> runCatching { windows().removeViewImmediate(v) } }
    view = null
  }

  private fun windows() = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager

  companion object {
    private const val TAG = "PhoneThemes"
    private const val TICK_MS = 50L
    private const val FADE_MS = 170L
    /** So long ours may take to come forward as the phone wakes. */
    private const val COMES_MS = 120L
    /** Then, and as often again, it is asked whether something else is in front. */
    private const val ASKS_MS = 260L
    /** Nobody is kept from the phone's own lock by a fault here. */
    private const val MOST_MS = 2500L
    private const val REST_MS = 30_000L
    private const val DARK_MS = 6000L

    // ---- The lock screen's wallpaper, read ahead ----

    @Volatile private var picture: Bitmap? = null
    @Volatile private var pictureOf: String? = null
    private val worker by lazy { Executors.newSingleThreadExecutor() }

    private fun prefs(context: Context) = context.getSharedPreferences("launcherkit_lock", Context.MODE_PRIVATE)

    /** As in [RecentsOverride.setPicture]: how the wallpaper hangs on the lock screen, and how dark it is there. */
    fun setPicture(context: Context, layers: List<String>, dark: Double) {
      prefs(context).edit().putString("picture", (listOf(dark.toString()) + layers).joinToString("\n")).apply()
      ready(context)
    }

    private fun ready(context: Context) {
      val of = prefs(context).getString("picture", null) ?: return
      if (of == pictureOf) return
      pictureOf = of
      worker.execute {
        val made = runCatching { RecentsOverride.drawn(context, of.lines(), 2) }.onFailure { Log.w(TAG, "Lock screen: no picture (${it.javaClass.simpleName})") }.getOrNull()
        // One that is on the screen just now is still being drawn: it is left to the system to let go of.
        if (pictureOf == of) if (made != null) picture = made else pictureOf = null
      }
    }
  }
}
