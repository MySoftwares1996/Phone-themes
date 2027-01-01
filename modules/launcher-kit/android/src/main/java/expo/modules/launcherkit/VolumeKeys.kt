package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.media.AudioAttributes
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import kotlin.math.abs
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * The volume keys bring a slim bar of glass beside them instead of Android's own: slide on it, or tap the dots for all
 * volumes (VolumeStage.tsx). Only for the media volume, and only while nothing else needs the keys: with a call, a ringing
 * phone or alarm, on the lock screen, with the screen off and in a camera they do what they always did. Switched off with
 * the "volumeKeys" setting.
 */
class VolumeKeys(private val service: AccessibilityService) {
  private val main = Handler(Looper.getMainLooper())
  private val windows = service.getSystemService(WindowManager::class.java)
  private val audio = service.getSystemService(AudioManager::class.java)
  private val prefs = service.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
  private var bar: Bar? = null
  /** The key that is down and was taken: its end is ours too. */
  private var taken = 0
  /** It was answered for so late that Android may have given it to the app in front as well: then that hears of its end too. */
  private var doubtful = false

  private fun wanted(): Boolean {
    if (prefs.getString("setting:$SETTING", "on") == "off") return false
    if (service.getSystemService(PowerManager::class.java)?.isInteractive != true) return false
    if (service.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true) return false
    if (audio.mode != AudioManager.MODE_NORMAL) return false
    if (OwnScreens.strip?.camera == true) return false
    // An alarm or a ringing app: the keys quieten that.
    return Build.VERSION.SDK_INT < 26 || audio.activePlaybackConfigurations.none {
      it.audioAttributes.usage in setOf(AudioAttributes.USAGE_ALARM, AudioAttributes.USAGE_NOTIFICATION_RINGTONE, AudioAttributes.USAGE_VOICE_COMMUNICATION)
    }
  }

  /** True where the key was used here, and goes to nobody else. */
  fun key(event: KeyEvent): Boolean {
    val code = event.keyCode
    if (code != KeyEvent.KEYCODE_VOLUME_UP && code != KeyEvent.KEYCODE_VOLUME_DOWN) return false
    if (event.action == KeyEvent.ACTION_UP) {
      if (taken != code) return false
      taken = 0
      main.removeCallbacks(again)
      return !doubtful
    }
    if (taken == code) return true
    if (taken != 0 || !wanted() || isLate(event)) return false
    doubtful = isLate(event, SLOW_MS)
    taken = code
    // Once this is answered: a bar that is made takes its time.
    main.post { step(code) }
    main.postDelayed(again, HOLD_MS)
    return true
  }

  /**
   * Android waits half a second for an answer, then the key goes on to the app in front as well. Were only its end taken
   * here, Android would press that key again and again: the volume ran down to nothing, its own bar beside it.
   */
  private fun isLate(event: KeyEvent, after: Long = LATE_MS) = SystemClock.uptimeMillis() - event.eventTime >= after

  private val again = object : Runnable {
    override fun run() {
      // Let go somewhere else, or longer than anybody holds a key.
      if (taken == 0) return
      step()
      main.postDelayed(this, REPEAT_MS)
    }
  }

  private fun step(code: Int = taken) {
    val up = code == KeyEvent.KEYCODE_VOLUME_UP
    runCatching { audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, if (up) AudioManager.ADJUST_RAISE else AudioManager.ADJUST_LOWER, 0) }
    // All volumes are on show already: those bars follow.
    if (PanelActivity.visible && PanelActivity.shows == PanelActivity.VOLUME) return
    show()
    bar?.kick(if (up) 1f else -1f)
  }

  private fun level(): Float {
    val most = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
    return if (most > 0) audio.getStreamVolume(AudioManager.STREAM_MUSIC) / most.toFloat() else 0f
  }

  private fun show() {
    main.removeCallbacks(hide)
    main.postDelayed(hide, STAYS_MS)
    val there = bar ?: runCatching { add() }.onFailure { Log.w(TAG, "Volume bar couldn't be shown: ${it.javaClass.simpleName}") }.getOrNull() ?: return
    there.comes(level())
  }

  private val hide = Runnable { bar?.goes() }

  /** At once: the screen goes off or turns, or the service ends. */
  fun stop() {
    main.removeCallbacksAndMessages(null)
    taken = 0
    bar?.let { runCatching { windows.removeViewImmediate(it) } }
    bar = null
  }

  @SuppressLint("RtlHardcoded")
  private fun add(): Bar {
    val density = service.resources.displayMetrics.density
    val made = Bar(density)
    val params = WindowManager.LayoutParams(
      (WIDE * density).toInt(), (TALL * density).toInt(), WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
        WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
      PixelFormat.TRANSLUCENT,
    )
    params.gravity = Gravity.TOP or Gravity.RIGHT
    params.y = ((service.resources.displayMetrics.heightPixels * HIGH).toInt() - (TOP * density).toInt()).coerceAtLeast(0)
    params.windowAnimations = 0
    params.title = "PhoneThemesVolume"
    windows.addView(made, params)
    ExtraDim.over()
    bar = made
    return made
  }

  @SuppressLint("ViewConstructor")
  private inner class Bar(private val density: Float) : View(service) {
    private val come = Spring(0f, 15f, 0.82f)
    private val level = Spring(this@VolumeKeys.level(), 20f)
    private val press = Spring(0f, 22f, 0.7f)
    /** Beyond an end, or by a key: a small stretch. */
    private val pull = Spring(0f, 24f, 0.6f)
    private val calm = Settings.Global.getFloat(service.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    private val pen = Paint(Paint.ANTI_ALIAS_FLAG)
    private val path = Path()
    private var last = 0L
    private var downY = 0f
    private var from = 0f
    private var dots = false
    private var moved = false

    init {
      contentDescription = "Volume"
    }

    fun comes(to: Float) {
      come.go(1f)
      level.go(to)
      postInvalidateOnAnimation()
    }

    fun goes() {
      come.go(0f)
      postInvalidateOnAnimation()
    }

    fun kick(way: Float) {
      pull.speed = way * 0.9f
      pull.go(0f)
      performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
      postInvalidateOnAnimation()
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: MotionEvent): Boolean {
      // What this may open is no list of recent apps.
      RecentApps.noteTouch()
      when (e.actionMasked) {
        MotionEvent.ACTION_OUTSIDE -> {
          main.removeCallbacks(hide)
          goes()
        }
        MotionEvent.ACTION_DOWN -> {
          main.removeCallbacks(hide)
          downY = e.rawY
          from = level.goal
          moved = false
          dots = e.y / density > TOP + LONG + 4
          if (!dots) press.go(1f)
        }
        MotionEvent.ACTION_MOVE -> if (!dots) {
          val up = (downY - e.rawY) / density
          if (abs(up) > 4) moved = true
          if (moved) {
            val to = from + up / LONG
            level.put(part(to))
            val over = to - part(to)
            if (over != 0f) pull.put((if (over > 0) 1 else -1) * 0.09f * (1 - 1 / (abs(over) * 5 + 1)))
            val most = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
            val now = (part(to) * most).roundToInt()
            if (now != audio.getStreamVolume(AudioManager.STREAM_MUSIC)) {
              runCatching { audio.setStreamVolume(AudioManager.STREAM_MUSIC, now, 0) }
              performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
            }
          }
        }
        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
          press.go(0f)
          pull.go(0f)
          if (dots && e.actionMasked == MotionEvent.ACTION_UP) {
            performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
            PanelActivity.open(service, PanelActivity.VOLUME)
            goes()
          } else {
            level.go(this@VolumeKeys.level())
            main.postDelayed(hide, STAYS_MS)
          }
        }
      }
      postInvalidateOnAnimation()
      return true
    }

    override fun onDraw(canvas: Canvas) {
      val now = SystemClock.uptimeMillis()
      val dt = if (last == 0L) 0.016f else min(0.05f, (now - last) / 1000f)
      var moving = come.step(dt, calm)
      moving = level.step(dt, calm) || moving
      moving = press.step(dt, calm) || moving
      moving = pull.step(dt, calm) || moving
      last = if (moving) now else 0L
      if (!moving && come.goal == 0f) {
        // Not from within its own drawing.
        main.post { if (bar === this && come.goal == 0f) { bar = null; runCatching { windows.removeViewImmediate(this) } } }
        return
      }
      canvas.save()
      canvas.scale(density, density)
      canvas.translate(70 * (1 - come.x), 0f)
      val al = part(come.x * 1.4f)
      val left = WIDE - SIDE - SLIM
      canvas.save()
      val grown = 1 + 0.045f * press.x
      canvas.scale(grown, grown, left + SLIM / 2, TOP + LONG / 2)
      canvas.scale(1 - abs(pull.x) * 0.5f, 1 + abs(pull.x), left + SLIM / 2, if (pull.x >= 0) TOP + LONG else TOP)
      val half = SLIM / 2
      path.reset()
      path.addRoundRect(left, TOP, left + SLIM, TOP + LONG, half, half, Path.Direction.CW)
      glass(canvas, al)
      canvas.save()
      canvas.clipPath(path)
      val surface = TOP + LONG * (1 - part(level.x))
      pen.style = Paint.Style.FILL
      pen.color = Color.WHITE
      pen.alpha = (250 * al).toInt()
      canvas.drawRect(left, surface, left + SLIM, TOP + LONG + 1, pen)
      canvas.restore()
      val sign = TOP + LONG - 24
      speaker(canvas, left + half, sign, part(level.x), if (surface < sign) BLUE else Color.WHITE, al)
      canvas.restore()
      // The dots under it.
      val y = TOP + LONG + 12 + ROUND / 2
      path.reset()
      path.addCircle(left + half, y, ROUND / 2, Path.Direction.CW)
      glass(canvas, al)
      pen.style = Paint.Style.FILL
      pen.color = Color.WHITE
      pen.alpha = (255 * al).toInt()
      for (i in -1..1) canvas.drawCircle(left + half + i * 6.4f, y, 2.1f, pen)
      canvas.restore()
      if (moving) postInvalidateOnAnimation()
    }

    private fun glass(canvas: Canvas, al: Float) {
      pen.style = Paint.Style.FILL
      pen.color = Color.rgb(48, 42, 58)
      pen.alpha = (184 * al).toInt()
      canvas.drawPath(path, pen)
      pen.style = Paint.Style.STROKE
      pen.strokeWidth = 0.9f
      pen.color = Color.WHITE
      pen.alpha = (92 * al).toInt()
      canvas.drawPath(path, pen)
    }

    /** A speaker, with one wave more for each third; crossed out when it is silent. */
    private fun speaker(canvas: Canvas, x: Float, y: Float, loud: Float, colour: Int, al: Float) {
      canvas.save()
      canvas.translate(x - 1.5f, y)
      path.reset()
      path.moveTo(-8f, -2.8f)
      path.lineTo(-4.6f, -2.8f)
      path.lineTo(-0.4f, -6.4f)
      path.lineTo(-0.4f, 6.4f)
      path.lineTo(-4.6f, 2.8f)
      path.lineTo(-8f, 2.8f)
      path.close()
      pen.style = Paint.Style.FILL_AND_STROKE
      pen.strokeJoin = Paint.Join.ROUND
      pen.strokeCap = Paint.Cap.ROUND
      pen.strokeWidth = 1.2f
      pen.color = colour
      pen.alpha = (255 * al).toInt()
      canvas.drawPath(path, pen)
      pen.style = Paint.Style.STROKE
      pen.strokeWidth = 1.7f
      if (loud < 0.005f) canvas.drawLine(-9f, -8f, 9f, 8f, pen)
      else for (i in 0 until (if (loud < 0.34f) 1 else if (loud < 0.67f) 2 else 3)) {
        val r = 3.6f + i * 3.1f
        canvas.drawArc(-r + 0.6f, -r, r + 0.6f, r, -42f, 84f, false, pen)
      }
      canvas.restore()
    }
  }

  companion object {
    const val SETTING = "volumeKeys"
    private const val TAG = "PhoneThemes"
    private const val LATE_MS = 500L
    private const val SLOW_MS = 200L
    private const val HOLD_MS = 420L
    private const val REPEAT_MS = 70L
    private const val STAYS_MS = 2600L
    private val BLUE = Color.rgb(10, 132, 255)
    // All in dp. How far down the bar begins, as a part of the screen; the rest as in the approved preview.
    private const val HIGH = 0.294f
    private const val WIDE = 84f
    private const val SIDE = 12f
    private const val SLIM = 48f
    private const val LONG = 170f
    private const val ROUND = 44f
    /** Room for the bar to stretch into. */
    private const val TOP = 20f
    private const val TALL = TOP + LONG + 12 + ROUND + 14
  }
}
