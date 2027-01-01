package expo.modules.launcherkit

import android.animation.ValueAnimator
import android.app.KeyguardManager
import android.app.Notification
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.ColorDrawable
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import java.util.concurrent.Executors

/**
 * The launcher's lock screen (JS component "lockscreen"). Android lets no app replace its secure lock, so this shows
 * on top of it when the phone is woken; swiping up asks Android to unlock (fingerprint, face or PIN as usual) and
 * the screen goes once the phone is unlocked, however that happened.
 */
class LockScreenActivity : ReactActivity() {
  private val handler = Handler(Looper.getMainLooper())
  private var resumed = false
  private var left = false
  private var watching = false
  /** Android's own unlock was asked for: its PIN pad stops this screen, and must not be covered again. */
  private var unlocking = false
  private var askedAt = 0L
  private val swipe by lazy {
    // The page hears of the same swipe as a rule, and asks by itself.
    LockSwipe(window.decorView) { handler.postDelayed({ if (!left) unlock() }, 40) }
  }
  private val made = SystemClock.uptimeMillis()
  /** When its page was first drawn, 0 before that. */
  private var drawnAt = 0L
  private val unlocked = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) = leave()
  }

  /**
   * Makes way for what is under it, which is seen through it from now on. Android would push the page away to the side, over
   * a pale sheet; a page that nothing is to be seen of any more has nothing to push. [softly]: it is on the screen, and goes
   * like a breath; else it has been covered, as by the PIN page, and is not to be seen once more.
   */
  private fun leave(softly: Boolean = resumed) {
    if (left) return
    left = true
    val page = window.decorView
    val clear = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && runCatching {
      window.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
      window.setFormat(PixelFormat.TRANSLUCENT)
      setTranslucent(true)
    }.getOrDefault(false)
    if (!clear) return finish()
    if (!softly || !ValueAnimator.areAnimatorsEnabled()) {
      page.alpha = 0f
      return finish()
    }
    page.animate().alpha(0f).setDuration(FADE_MS).withEndAction { finish() }
    // Should the screen go dark on the way: an animation may not come to its end then.
    handler.postDelayed({ if (!isFinishing) finish() }, FADE_MS * 3)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    overridePendingTransition(0, 0)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) setShowWhenLocked(true)
    current = this
    val page = window.decorView
    page.viewTreeObserver.addOnPreDrawListener(object : ViewTreeObserver.OnPreDrawListener {
      override fun onPreDraw(): Boolean {
        if (views(page) < PAGE_VIEWS) return true
        drawnAt = SystemClock.uptimeMillis()
        page.viewTreeObserver.removeOnPreDrawListener(this)
        return true
      }
    })
    watching = runCatching { registerReceiver(unlocked, IntentFilter(Intent.ACTION_USER_PRESENT)) }.isSuccess
  }

  /** How many views there are, counted no further than needed: the empty window has a few of its own. */
  private fun views(of: View): Int {
    if (of !is ViewGroup) return 1
    var n = 1
    for (i in 0 until of.childCount) {
      n += views(of.getChildAt(i))
      if (n >= PAGE_VIEWS) break
    }
    return n
  }

  override fun getMainComponentName(): String = "lockscreen"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {}

  /**
   * Hides Android's navigation bar while this screen is up: its Home gesture would leave for the phone's own lock
   * screen, a second one. A swipe from the edge only brings the bar back for a moment.
   */
  private fun hideNavigationBar() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      window.insetsController?.let {
        it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        it.hide(WindowInsets.Type.navigationBars())
      }
    } else {
      @Suppress("DEPRECATION")
      window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
        View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
    }
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) hideNavigationBar()
  }

  override fun onResume() {
    super.onResume()
    resumed = true
    unlocking = false
    // It is up: earlier returns worked, so they no longer count toward giving up.
    returns.clear()
    hideNavigationBar()
    // Unlocked while this screen was hidden: leave at once. Not while the screen is off: Android may lock a moment
    // after the screen goes dark. Never in the way of somebody calling. A call that is going on has its screen over this one,
    // or was sent to the pill.
    val awake = getSystemService(PowerManager::class.java)?.isInteractive == true
    val locked = getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true
    if ((awake && !locked) || hidesCall(this)) leave(softly = false)
  }

  override fun onPause() {
    resumed = false
    // React Native knows already, and complains of hearing it twice (OwnScreens.passOn).
    try {
      super.onPause()
    } catch (_: AssertionError) {
    }
  }

  /** Pushed aside with the phone still locked, as by a Home swipe from the very bottom: it comes back. */
  override fun onStop() {
    super.onStop()
    if (!left && !unlocking) comeBack(this)
  }

  /** Back does nothing on a lock screen. */
  @Deprecated("Back is handled here on purpose")
  override fun onBackPressed() {}

  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    runCatching { swipe.see(event) }
    return super.dispatchTouchEvent(event)
  }

  /** Android's own unlock: its fingerprint, face or PIN prompt, or straight through on a phone without a lock. */
  fun unlock(then: (() -> Unit)? = null) {
    val now = SystemClock.uptimeMillis()
    // One swipe, heard of twice.
    if (then == null && unlocking && now - askedAt < ONCE_MS) return
    askedAt = now
    ask(then, 0)
  }

  private fun ask(then: (() -> Unit)?, tries: Int) {
    val km = getSystemService(KeyguardManager::class.java)
    if (km == null || !km.isKeyguardLocked || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      then?.invoke()
      leave()
      return
    }
    unlocking = true
    km.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
      override fun onDismissSucceeded() {
        then?.invoke()
        leave()
      }

      // Not unlocked after all: this screen guards the phone again.
      override fun onDismissCancelled() {
        unlocking = false
      }

      // Android would not hear of it just then, as with this screen not quite in front yet: once more. After that it makes
      // way for the phone's own lock screen: nobody is kept out by a fault here.
      override fun onDismissError() {
        android.util.Log.w("PhoneThemes", "Lock screen: the phone did not ask to unlock, ${if (tries < TRIES) "again" else "its own is let through"}")
        unlocking = tries >= TRIES
        if (left || isFinishing) return
        if (tries < TRIES) handler.postDelayed({ if (!left && !unlocking && locked(this@LockScreenActivity)) ask(then, tries + 1) }, 250)
        else moveTaskToBack(true)
      }
    })
  }

  /**
   * An alarm, timer or call arrived while this screen is up. Android would only show a banner over it, so after a
   * moment open the alert's own screen; closing it comes back here.
   */
  fun fullScreenAlert(intent: PendingIntent) {
    handler.postDelayed({
      if (!resumed || left || isFinishing) return@postDelayed
      runCatching {
        if (Build.VERSION.SDK_INT >= 34) {
          intent.send(this, 0, null, null, null, null, mayOpenScreen())
        } else {
          intent.send()
        }
      }
    }, 1200L)
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    if (watching) runCatching { unregisterReceiver(unlocked) }
    watching = false
    if (current === this) current = null
    super.onDestroy()
  }

  override fun finish() {
    super.finish()
    overridePendingTransition(0, 0)
  }

  companion object {
    @Volatile
    var current: LockScreenActivity? = null
      private set

    private val main = Handler(Looper.getMainLooper())

    private const val FADE_MS = 240L
    private const val ONCE_MS = 800L
    private const val TRIES = 2
    private const val PAGE_VIEWS = 16
    /** Its pictures follow its words by a moment. */
    private const val PICTURES_MS = 90L
    /** By then one that was started in the dark waits behind the dark screen. */
    private const val SETTLED_MS = 2500L

    /** It is in front, and there is something to be seen on it. */
    val up get() = current?.let { it.resumed && !it.left && it.drawnAt != 0L && SystemClock.uptimeMillis() - it.drawnAt > PICTURES_MS } == true
    /** It is there, in front or about to be. */
    val settled get() = current?.let { !it.left && !it.isFinishing && (it.drawnAt != 0L || SystemClock.uptimeMillis() - it.made > SETTLED_MS) } == true
    val unlocks get() = current?.unlocking == true

    fun awake(context: Context) = context.getSystemService(PowerManager::class.java)?.isInteractive == true
    fun locked(context: Context) = context.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true

    /** The lock screen is switched on, and nobody is on the phone. */
    fun wanted(context: Context) = enabled(context) && !rings(context) && !(inCall(context) && !callLeft())

    /** Tells, a moment later, whether something else than a lock screen is in front, or the page for the PIN. */
    fun look(service: LockScreenService, tell: (Boolean) -> Unit) {
      eyes.execute {
        val front = inFront(service)
        main.post { tell(front.stays && front.name != service.packageName) }
      }
    }
    private val returns = ArrayDeque<Long>()

    /** From the moment the screen goes off until the phone is unlocked: the phone's own lock screen is not to be seen. */
    private var guards = false
    /** A look is on its way. */
    private var looks = false
    /** Since when the phone's own lock screen is in front, while a call of another app goes on. */
    private var bareSince = 0L
    private const val CALL_COMES_MS = 1000L

    /**
     * Puts the screen back if, a moment from now, the phone is awake, still locked and showing only its own lock
     * screen. Anything else in front (camera, a call, an alarm) is left alone. After four returns in ten seconds that did not
     * bring it up, the phone's own screen is let through, so that a fault here can never keep the person out.
     */
    fun comeBack(context: Context) {
      val app = context.applicationContext
      // Several looks: the first may come while the screen is still starting up (a cold start of the app takes a moment).
      for (delay in longArrayOf(300L, 900L, 1800L, 3500L)) main.postDelayed({ putBack(app) }, delay)
    }

    /**
     * The service has begun with the screen lit: after a restart, or the app had ended under the lock screen. A phone that is
     * locked then shows its own lock screen, and no screen goes off or on to change that. One whose PIN has just been typed is
     * on its way in.
     */
    fun begun(context: Context) {
      val guard = context.getSystemService(KeyguardManager::class.java) ?: return
      if (!guard.isKeyguardLocked || (guard.isKeyguardSecure && !guard.isDeviceLocked) || !enabled(context)) return
      guards = true
      comeBack(context)
    }

    /** The screen goes off: from now on it is watched over, until [unlockedNow]. */
    fun screenOff(context: Context) {
      guards = true
      bareSince = 0L
      // The PIN page was left with the power button: nobody is unlocking any more.
      current?.unlocking = false
      show(context)
    }

    fun unlockedNow() {
      guards = false
    }

    /** A window came or went while the phone is locked: a call has ended, the camera was closed. What is in front is looked at. */
    fun windowsChanged(context: Context) {
      if (!guards || looks || current?.resumed == true || !enabled(context)) return
      looks = true
      val app = context.applicationContext
      main.postDelayed({ looks = false; putBack(app) }, 450L)
    }

    /** What the phone's own page for the PIN is made of, by the names its parts have. */
    private val PAD = Regex("pin_?entry|password_?entry|pattern_?view|num_?pad|key_?pad|digit_?\\d|/key_?\\d", RegexOption.IGNORE_CASE)

    /** The person is about to unlock on the phone's own page: nothing is to come over that. */
    private fun asksForPin(root: AccessibilityNodeInfo?): Boolean {
      val all = arrayListOf(root ?: return false)
      var i = 0
      while (i < all.size && all.size < 400) {
        val n = all[i++]
        if (!n.isVisibleToUser) continue
        if (n.isPassword || PAD.containsMatchIn(n.viewIdResourceName ?: "")) return true
        for (k in 0 until n.childCount) n.getChild(k)?.let { all += it }
      }
      return false
    }

    /** Whether this window belongs to the phone's own lock or always-on screens, and so is covered by ours. */
    private fun isPhoneOwn(front: String): Boolean {
      val p = front.lowercase()
      if (p.contains("systemui") || p.contains("keyguard") || p.contains("aod") || p.contains("lockscreen")) return true
      // Other makers' system packages (ColorOS, OnePlus) draw their own lock screens, but not a call, camera or alarm.
      val maker = p.startsWith("com.oplus.") || p.startsWith("com.coloros.") || p.startsWith("com.oneplus.")
      return maker && listOf("camera", "call", "dialer", "clock", "alarm", "phone").none { p.contains(it) }
    }

    /** What is in front of the locked phone. [stays]: nothing is to come over that. */
    private class InFront(val name: String?, val stays: Boolean, val app: Boolean)

    /** On [eyes]. */
    private fun inFront(service: LockScreenService): InFront {
      val root = runCatching { service.rootInActiveWindow }.getOrNull()
      val front = root?.packageName?.toString()
      if (front != null && !isPhoneOwn(front)) {
        // The page behind the lock screen may still go for the one in front: only what can be seen counts.
        val seen = runCatching {
          service.windows.any { it.type == AccessibilityWindowInfo.TYPE_APPLICATION && it.root?.packageName?.toString() == front }
        }.getOrDefault(true)
        if (seen) return InFront(front, stays = true, app = true)
      }
      return InFront(front, stays = runCatching { asksForPin(root) }.getOrDefault(false), app = false)
    }

    /** The windows answer for themselves, and may take their time: they are asked here, so that the launcher goes on being drawn. */
    private val eyes by lazy { Executors.newSingleThreadExecutor() }
    private var asking = false

    private fun putBack(app: Context) {
      val service = LockScreenService.instance ?: return
      if (!mayComeBack(app)) return
      if (asking) {
        main.postDelayed({ putBack(app) }, 450L)
        return
      }
      asking = true
      eyes.execute {
        val front = inFront(service)
        main.post {
          asking = false
          if (front.app) bareSince = 0L
          // Woken, unlocked or rung meanwhile.
          if (!front.stays && mayComeBack(app)) comesBack(app, service, front.name)
        }
      }
    }

    private fun mayComeBack(app: Context): Boolean {
      val awake = app.getSystemService(PowerManager::class.java)?.isInteractive == true
      val locked = app.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true
      // Not locked at all, or no more: there is nothing to watch over.
      if (awake && !locked) guards = false
      // Somebody is calling: that comes first, whoever shows it.
      return awake && locked && current?.resumed != true && current?.unlocking != true && !rings(app) && !OwnScreens.callSeen
    }

    private fun comesBack(app: Context, service: LockScreenService, front: String?) {
      val now = SystemClock.uptimeMillis()
      if (inCall(app) && !callLeft()) {
        // The theme's own is there, or on its way. Another app's may take a moment to come up as the phone wakes.
        if (OwnScreens.callScreen) return
        if (bareSince == 0L) bareSince = now
        if (now - bareSince < CALL_COMES_MS) {
          main.postDelayed({ putBack(app) }, CALL_COMES_MS)
          return
        }
      }
      bareSince = 0L
      while (returns.firstOrNull()?.let { now - it > 10_000 } == true) returns.removeFirst()
      // Only returns that did not bring the screen up count (one that did clears them in onResume).
      if (returns.size >= 4) return
      returns.addLast(now)
      android.util.Log.w("PhoneThemes", "Lock screen put back, the phone showed ${front ?: "its own"}${if (inCall(app)) ", in a call" else ""}")
      if (!enabled(app)) return
      service.coverLock()
      open(service)
    }

    /**
     * Somebody is calling, and it has not been answered yet. The sound tells of it only where the phone rings aloud: on vibrate and
     * on silent this screen came over the page of the call. The theme's own call says it itself, and is in the pill once its page was left.
     */
    private fun rings(context: Context) = NotificationCenterService.ownCallLeft?.let { left -> !left || OwnScreens.callScreen } ?: aloud(context)

    private fun aloud(context: Context) = context.getSystemService(AudioManager::class.java)?.mode == AudioManager.MODE_RINGTONE

    /** The page of a call that rings lies behind this screen. The theme's own, if it is only on its way, comes over it by itself. */
    private fun hidesCall(context: Context) = if (NotificationCenterService.ownCallLeft != null) OwnScreens.callScreen else aloud(context)

    fun inCall(context: Context): Boolean {
      val mode = context.getSystemService(AudioManager::class.java)?.mode
      return mode == AudioManager.MODE_RINGTONE || mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_IN_COMMUNICATION || NotificationCenterService.callRings
    }

    /** Switched on in the launcher's Settings. */
    private fun enabled(context: Context): Boolean =
      context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE).getString("setting:lockScreenOn", null) == "on"

    /** A call of the theme's phone app rings or goes on, and its screen was left: it is in the pill. */
    private fun callLeft(): Boolean = runCatching {
      val call = NotificationCenterService.instance?.let { service ->
        service.activeNotifications.firstOrNull { it.packageName == service.packageName && it.notification.category == Notification.CATEGORY_CALL && it.isOngoing }
      } ?: return false
      val x = call.notification.extras
      (!x.getBoolean("pt.ringing") || x.getBoolean("pt.left")) && !OwnScreens.callScreen
    }.getOrDefault(false)

    /**
     * Puts the lock screen up as the screen goes off, so it is there the moment the phone is woken. In a call only if the
     * call's own screen was left: the screen also goes off when the phone is held to the ear.
     */
    fun show(context: Context) {
      if (current?.resumed == true || !wanted(context)) return
      open(context)
    }

    private fun open(context: Context) {
      // On its way out, it would take the new one along.
      current?.let { if (it.left && !it.isFinishing) it.finish() }
      // Not `current != null`: one left behind by Home must come back, and singleInstance never makes a second.
      runCatching {
        context.startActivity(
          Intent(context, LockScreenActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION or Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS)
        )
      }.onFailure { android.util.Log.w("PhoneThemes", "Lock screen couldn't open: ${it.javaClass.simpleName}") }
    }
  }
}
