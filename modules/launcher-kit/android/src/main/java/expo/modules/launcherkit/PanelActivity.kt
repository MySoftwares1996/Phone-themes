package expo.modules.launcherkit

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Bundle
import android.os.Build
import android.os.SystemClock
import android.view.ViewTreeObserver
import android.view.WindowManager
import androidx.activity.BackEventCompat
import androidx.activity.OnBackPressedCallback
import androidx.annotation.RequiresApi
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import java.lang.ref.WeakReference
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.sqrt
import org.json.JSONObject

/** Where the launcher's settings are kept (LauncherKitModule). */
private const val PREFS = "launcher_kit"

/**
 * The Notification Center or Control Center as a screen of its own, so it opens over any app and closing it goes
 * back there. Shows the JS component "panel"; which of the two is the launch prop "panel".
 */
class PanelActivity : ReactActivity() {
  private var openedAt = 0L
  /** Which page this is, told to its JavaScript. */
  private val page = ++pages
  /** Pulled down anew: another page takes the place of this one. */
  private var renewed = false
  /** What is behind this window is blurred by the phone itself; the panel's tint can then be light. */
  private var blurred = false
  /** How far, in pixels; 0 for not at all. The status bar over it does the same to its own ground. */
  var radius = 0
    private set

  override fun onCreate(savedInstanceState: Bundle?) {
    // Worked out first: the JavaScript is told as it starts.
    radius = blurRadius()
    blurred = radius > 0
    super.onCreate(null)
    dark = darkness()
    // It comes as the page does (onAttachedToWindow). Turned to the other centre while open, it is there already.
    there = if (turned) 1f else 0f
    blurNow = radius * depth(there)
    window.setBackgroundDrawable(ground)
    shade()
    if (radius > 0 && Build.VERSION.SDK_INT >= 31) {
      window.addFlags(WindowManager.LayoutParams.FLAG_BLUR_BEHIND)
      window.attributes = window.attributes.also { it.blurBehindRadius = blurNow.roundToInt() }
    }
    turned = false
    followBack()
    openedAt = SystemClock.uptimeMillis()
    stepsBack = false
    waiting = false
    overridePendingTransition(0, 0)
    // Never behind the lock, to appear later at unlock.
    if (getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true) finish()
  }

  override fun getMainComponentName(): String = "panel"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
      override fun getLaunchOptions(): Bundle =
        Bundle().apply {
          putString("panel", wanted)
          putBoolean("blurred", blurred)
          putBoolean("ground", true)
          putInt("page", page)
        }
    }

  /**
   * How far the phone is asked to blur behind, in pixels, as chosen under Appearance. 0 where it can't: before
   * Android 12, on a phone that has window blur switched off, and with Battery saver on.
   */
  private fun blurRadius(): Int {
    if (Build.VERSION.SDK_INT < 31) return 0
    if (getSystemService(WindowManager::class.java)?.isCrossWindowBlurEnabled != true) return 0
    val level = runCatching {
      val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      JSONObject(prefs.getString("setting:launcherSettings", null) ?: "{}").optString("panelBlur")
    }.getOrDefault("")
    val dp = when (level) {
      "light" -> 20f
      "strong" -> 50f
      else -> 36f
    }
    return (dp * resources.displayMetrics.density).toInt()
  }

  // ---- What is behind it is blurred and darkened as the page comes, and clear again as it goes: never at one stroke ----

  /** The darkness, drawn by the window itself: there from its first picture on, long before the words of the page. */
  private val ground = ColorDrawable(Color.TRANSPARENT)
  /** How dark it gets, as chosen under Appearance (the same as in Panel.tsx, which draws it on older apps). */
  private var dark = 0f
  /** How much of the two is there at this moment, 0 to 1. */
  private var there = 0f
  /** How far it is blurred, in pixels. */
  private var blurNow = 0f
  private var blurring: ValueAnimator? = null

  private fun darkness(): Float {
    val clear = runCatching {
      JSONObject(getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("setting:launcherSettings", null) ?: "{}").optDouble("panelClear", 0.0)
    }.getOrDefault(0.0)
    // Only a small window lies on the page then: that stays to be seen.
    if (wanted == ICONS) return 0.3f
    return (if (blurred) 0.65f else 0.97f) * (1 - clear.toFloat().coerceIn(0f, 1f))
  }

  private fun shade() {
    ground.color = Color.argb((255 * dark * there).roundToInt(), 10, 18, 34)
  }

  /** A little blur already hides everything: in even steps of pixels it would come at one stroke, and go at one. */
  private fun depth(part: Float) = part * sqrt(part)

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    // From its first picture on, not with the first words of the page: the pull is answered before those are there. And not
    // from when the window was asked for: what had passed until it was seen would be skipped.
    val page = window.decorView
    page.viewTreeObserver.addOnPreDrawListener(object : ViewTreeObserver.OnPreDrawListener {
      override fun onPreDraw(): Boolean {
        page.viewTreeObserver.removeOnPreDrawListener(this)
        page.postOnAnimation { if (there < 1f && blurring == null) comes() }
        return true
      }
    })
  }

  private fun comes() {
    blur(1f, COMES_MS, false)
    OwnScreens.strip?.tint(dark, COMES_MS)
  }

  /** To this [part] of its full strength in [time] ms. [leaves]: as the page is pushed up and away. */
  fun blur(part: Float, time: Long, leaves: Boolean) {
    blurring.also { blurring = null }?.cancel()
    window.decorView.removeCallbacks(settle)
    val to = part.coerceIn(0f, 1f)
    if (time <= 0) return stand(to)
    blurring = ValueAnimator.ofFloat(there, to).apply {
      duration = time
      interpolator = if (leaves && to < there) TINT_LEAVES else TINT_COMES
      addUpdateListener { stand(it.animatedValue as Float) }
      addListener(object : AnimatorListenerAdapter() {
        override fun onAnimationEnd(animation: Animator) {
          // Not when another took its place.
          if (blurring !== animation) return
          blurring = null
          said = 0
          if (to > 0 && radius > 0) window.decorView.postDelayed(settle, AGAIN_AFTER_MS[0])
        }
      })
      start()
    }
  }

  private fun stand(part: Float) {
    there = part
    shade()
    if (radius > 0 && Build.VERSION.SDK_INT >= 31) blurTo(radius * depth(part))
  }

  private var said = 0

  /**
   * Said again when all is at rest: a pixel less, all of it, and the same some more times. Android fades the blur in by
   * itself as it first shows this window, which a busy phone does seconds after the page is there, and the last step of
   * that comes after the last one from here: the page then lay over a sharp home screen.
   */
  private val settle: Runnable = object : Runnable {
    override fun run() {
      if (Build.VERSION.SDK_INT < 31 || isDestroyed || blurring != null || blurNow < 2) return
      val pixels = blurNow.roundToInt() - if (said % 2 == 0) 1 else 0
      window.attributes = window.attributes.also { it.blurBehindRadius = pixels }
      said++
      if (said < AGAIN_AFTER_MS.size) window.decorView.postDelayed(this, AGAIN_AFTER_MS[said])
    }
  }

  /** In small steps: Android is told of each one, and one of a pixel or two is not seen while everything moves. */
  @RequiresApi(31)
  private fun blurTo(to: Float) {
    blurNow = to
    val pixels = to.roundToInt()
    val shown = window.attributes.blurBehindRadius
    val end = pixels == 0 || pixels == radius
    if (isDestroyed || shown == pixels || (!end && abs(pixels - shown) < radius / BLUR_STEPS)) return
    window.attributes = window.attributes.also { it.blurBehindRadius = pixels }
  }

  /** Pulled again while open: show the side that was pulled now. */
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    // One pull can be reported twice (the strip, then Android's panel it set off).
    if (SystemClock.uptimeMillis() - openedAt < 600) return
    // Left for Home a moment ago, it comes anew.
    turned = visible
    renewed = true
    recreate()
  }

  /**
   * The page has gone up and away. Pulled down again in that very moment, the new one stays: closing "the one in front" would
   * take that away, and the pull would bring nothing.
   */
  fun gone(which: Int) {
    if (which == page && !renewed) finish()
  }

  override fun onResume() {
    super.onResume()
    front = WeakReference(this)
  }

  override fun onStart() {
    super.onStart()
    visible = true
  }

  private var leftAt = 0L

  /**
   * Left for another app or Home: closed, as Android's own panel is. Android says so a while later, and the person may have
   * pulled it down again by then: that pull uses this same screen, and closing it would leave nothing.
   */
  override fun onStop() {
    visible = false
    super.onStop()
    if (isChangingConfigurations || isFinishing || waiting) return
    if (pulledAt <= leftAt) return finish()
    window.decorView.postDelayed({ if (!visible && !isFinishing && !isDestroyed) finish() }, AGAIN_MS)
  }

  override fun onPause() {
    leftAt = SystemClock.uptimeMillis()
    // React Native knows already, and complains of hearing it twice (OwnScreens.passOn).
    try {
      super.onPause()
    } catch (_: AssertionError) {
    }
  }

  /** When Back was handed to the page, 0 once that has done something about it. */
  private var asked = 0L
  private var handing = false

  /**
   * Back closes the panel, whatever the home screen behind it would do with Back (its JavaScript shares the panel's).
   * Only while the panel says it has a step of its own to go back (the tile editor, or going away softly) is Back handed
   * to it. A page too busy to answer is closed by the next one.
   */
  @Deprecated("Back is handled here on purpose")
  override fun onBackPressed() {
    val now = SystemClock.uptimeMillis()
    // `handing`: there was nobody to hand it to, and it came straight back here.
    if (handing || !stepsBack || (asked > 0 && now - asked > UNANSWERED_MS)) return finish()
    asked = now
    handing = true
    @Suppress("DEPRECATION")
    super.onBackPressed()
    handing = false
  }

  /** The page had no step to go back after all. */
  override fun invokeDefaultOnBackPressed() = finish()

  /**
   * The swipe back from the side of the screen (Android 14 and later tell how far it has come): the page goes along with
   * the finger, and all the way when it is let go. Below that, and with three buttons, Back is Back.
   */
  private fun followBack() = onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
    override fun handleOnBackStarted(backEvent: BackEventCompat) = tell(0f)
    override fun handleOnBackProgressed(backEvent: BackEventCompat) = tell(backEvent.progress)
    override fun handleOnBackCancelled() = tell(-1f)

    override fun handleOnBackPressed() {
      @Suppress("DEPRECATION")
      onBackPressed()
    }

    private fun tell(part: Float) {
      if (stepsBack) onBack?.invoke(part)
    }
  })

  override fun finish() {
    super.finish()
    overridePendingTransition(0, 0)
  }

  companion object {
    private const val COMES_MS = 460L
    /** Besides the two centres: the window with the notifications of the status bar's icons, and the screen with all volumes. */
    const val ICONS = "icons"
    const val VOLUME = "volume"
    /** What the one in front shows. */
    val shows get() = wanted
    /** Each one is a call to the system on the thread that draws, in the very moment the page comes in: more of them made it stutter. */
    private const val BLUR_STEPS = 8
    /** When it is said again: each so long after the one before (`settle`). */
    private val AGAIN_AFTER_MS = longArrayOf(180, 200, 900, 300, 2000, 300, 4000, 300)
    /** One that was asked for and has still not come after this long does not come any more. */
    private const val AGAIN_MS = 5000L
    private var pages = 0
    /** When one was last asked for. */
    @Volatile private var pulledAt = 0L
    /** A page that has done nothing about Back for this long is stuck. */
    private const val UNANSWERED_MS = 700L

    /** Tells the page how far a swipe back has come, 0 to 1; -1 when it was taken back. */
    @Volatile var onBack: ((Float) -> Unit)? = null

    /** The page did something about Back. */
    fun answered() {
      front?.get()?.asked = 0L
    }

    /** Pulled down the other centre while this one was open: that one takes its place as it is. */
    private var turned = false

    /** The panel last in front, for a picture of it. */
    @Volatile var front: WeakReference<PanelActivity>? = null

    @Volatile
    var visible = false
      private set

    /** A screen of ours is waiting for an answer (the code scanner): the panel stays to receive it. */
    @Volatile var waiting = false

    @Volatile var stepsBack = false

    /** The side last pulled. Kept here: a recreated activity is handed its first Intent again. */
    @Volatile private var wanted = TopSwipe.CONTROLS

    fun open(context: Context, panel: String) {
      if (context.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true) return
      wanted = panel
      RecentApps.noteTouch()
      pulledAt = SystemClock.uptimeMillis()
      android.util.Log.i("PhoneThemes", "Opening the $panel centre")
      runCatching {
        context.startActivity(
          Intent(context, PanelActivity::class.java)
            // Nobody is leaving the app beneath: told so, one that plays a film went into a small window of its own (the owner's film of
            // 30 Dec, 11:13 pm).
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION or Intent.FLAG_ACTIVITY_NO_USER_ACTION),
        )
      }.onFailure { android.util.Log.w("PhoneThemes", "Panel couldn't open: ${it.javaClass.simpleName}") }
    }
  }
}
