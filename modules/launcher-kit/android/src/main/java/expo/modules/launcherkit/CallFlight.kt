package expo.modules.launcherkit

import android.annotation.SuppressLint
import android.app.Activity
import android.app.ActivityOptions
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import android.view.MotionEvent
import android.view.PixelCopy
import android.view.VelocityTracker
import android.view.View
import android.view.ViewGroup
import com.facebook.react.uimanager.util.ReactFindViewUtil
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.max

/**
 * The call screen goes into the black pill as it is left, and comes out of the pill's bar as that is tapped (the owner's yes to
 * the preview, 31 Dec). The pill itself does the moving ([Island]): it is laid over the whole screen with a picture of the call
 * screen in it, the real one goes from under it, and it draws itself together round the camera. The way back is the same, with
 * the real one coming under it once it fills the screen.
 *
 * Where the pill is not there (the bar switched off, the phone locked, on its side, or without animations) nothing of this
 * happens, and the call screen comes and goes as Android has it. `callFlight` in the tuning switches it off.
 */
internal object CallFlight {
  private const val TAG = "PhoneThemes"
  /** The caller's picture on the page, by the name it has in JavaScript. */
  private const val FACE = "call-face"
  /** In dp: so far up a finger must go for the page to follow it, and so far for it to go. */
  private const val START = 7f
  private const val ENOUGH = 90f
  /** Upwards, in dp a second: a flick. */
  private const val FLICK = -350f

  private val main = Handler(Looper.getMainLooper())
  private val painter by lazy { Executors.newSingleThreadExecutor { Thread(it, "call-picture").apply { priority = Thread.MAX_PRIORITY } } }

  /** What the page looked like as it was left. Only in memory, and only as long as the call lasts. */
  private var page: Island.Page? = null
  private var takenAt = 0L
  /** Of whom it is, and whether that call was still ringing: as the pill first told of it afterwards. */
  private var whose: String? = null
  private var rang = false
  /** Where the caller's picture stands while it rings, and once it was answered. Only a place on the screen. */
  private val spots = HashMap<Boolean, RectF>()

  /** The home screen lay behind the call screen as that came. */
  private var overHome = false
  /** It goes by our own hand. */
  private var going = false
  private var goingAt = 0L

  private fun isCall(screen: Activity?) = screen != null && screen.javaClass.simpleName == "InCallActivity"

  /** Whether the pill can take the call screen, or give it, now. */
  private fun may(): Boolean {
    val own = LockScreenService.instance ?: return false
    return Build.VERSION.SDK_INT >= 26 && RecentList.tune(own).optBoolean("callFlight", true) && OwnScreens.strip?.flies == true
  }

  /** The call screen is in front, and a finger at the foot of the screen would take it to the pill. */
  fun over(screen: Activity?) = isCall(screen) && !screen!!.isFinishing && may()

  /** A finger, or the way there, is under way. */
  val busy get() = pull?.let { it.ours && SystemClock.uptimeMillis() - it.at < 5000 } == true || going && SystemClock.uptimeMillis() - goingAt < 1500

  // ---- The picture ----

  /** The page as it is, and the caller's picture out of it. [then] on the main thread, with nothing where there is none. */
  @SuppressLint("NewApi")
  private fun picture(screen: Activity, then: (Island.Page?) -> Unit) {
    val whole = screen.window?.peekDecorView()
    if (whole == null || whole.width <= 0 || whole.height < whole.width || !whole.isAttachedToWindow) return then(null)
    val at = placeOf(whole)
    val copy = runCatching { Bitmap.createBitmap(whole.width, whole.height, Bitmap.Config.ARGB_8888) }.getOrNull() ?: return then(null)
    runCatching {
      PixelCopy.request(screen.window, copy, { result ->
        if (result != PixelCopy.SUCCESS) return@request then(null)
        painter.execute {
          val face = at?.let { runCatching { round(copy, it) }.getOrNull() }
          val fast = runCatching { copy.copy(Bitmap.Config.HARDWARE, false) }.getOrNull() ?: copy
          val made = Island.Page(fast, face, at?.takeIf { face != null }?.let { parts(it, copy.width) })
          main.post {
            page = made
            takenAt = SystemClock.uptimeMillis()
            whose = null
            then(made)
          }
        }
      }, main)
    }.onFailure { Log.w(TAG, "Call: no picture (${it.javaClass.simpleName})"); then(null) }
  }

  private fun parts(at: Rect, wide: Int) = RectF(at.left / wide.toFloat(), at.top / wide.toFloat(), at.right / wide.toFloat(), at.bottom / wide.toFloat())

  private fun faceOn(whole: View): View? = runCatching { ReactFindViewUtil.findView(whole, FACE) }.getOrNull()

  /** Where the caller's picture stands on the page, in pixels; null where all of it is not to be seen. */
  private fun placeOf(whole: View): Rect? {
    val face = faceOn(whole)?.takeIf { it.width > 0 && it.isShown } ?: return null
    val a = IntArray(2).also(face::getLocationInWindow)
    val at = Rect(a[0], a[1], a[0] + face.width, a[1] + face.width)
    return at.takeIf { it.left >= 0 && it.top >= 0 && it.right <= whole.width && it.bottom <= whole.height }
  }

  /** A round one, clear round about. On the page itself there is nothing left in its place: it is on its way by itself, and would be seen twice. */
  private fun round(whole: Bitmap, at: Rect): Pic {
    val cut = Bitmap.createBitmap(whole, at.left, at.top, at.width(), at.height())
    val made = Bitmap.createBitmap(cut.width, cut.height, Bitmap.Config.ARGB_8888)
    val half = cut.width / 2f
    Canvas(made).drawCircle(half, half, half - 0.5f, Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = BitmapShader(cut, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP) })
    Canvas(whole).drawCircle(at.exactCenterX(), at.exactCenterY(), half - 1.5f, Paint(Paint.ANTI_ALIAS_FLAG).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.CLEAR) })
    return Pic(made)
  }

  /** The caller's picture for the pill, where the call of [title] had its page left; null: the app's icon. */
  fun face(title: String, rings: Boolean): Pic? {
    val now = page ?: return null
    if (whose == null) {
      whose = title
      rang = rings
      now.at?.let { spots[rings] = it }
    }
    if (whose != title) {
      forget()
      return null
    }
    return now.face
  }

  /** No call is on any more. One that was left just now may not have been told of yet. */
  fun none() {
    if (page != null && !going && !OwnScreens.callScreen && SystemClock.uptimeMillis() - takenAt > 4000) forget()
  }

  private fun forget() {
    page = null
    whose = null
  }

  // ---- Into the pill ----

  /** From JavaScript: Back on the call screen. False: it goes as Android has it. */
  fun leave(): Boolean {
    val screen = OwnScreens.front ?: return false
    if (!over(screen) || busy) return false
    main.post {
      if (!over(screen)) return@post
      goes()
      behind(overHome) { back ->
        picture(screen) { shot ->
          val strip = OwnScreens.strip
          if (shot == null || strip?.holds(shot, back, back != null, 1f) { away(screen, home = false) } != true) away(screen, home = false)
        }
      }
    }
    return true
  }

  private fun goes() {
    going = true
    goingAt = SystemClock.uptimeMillis()
  }

  /** The home screen as it looked last, where that is what will be seen. */
  private fun behind(home: Boolean, then: (Bitmap?) -> Unit) = if (home) RecentApps.homePicture(then) else then(null)

  /** The real page goes, unseen, and the pill draws itself together. [home]: to the home screen, else to what was there before the call. */
  private fun away(screen: Activity, home: Boolean) {
    goes()
    val from = SystemClock.uptimeMillis()
    val gone = runCatching {
      if (home) toHome() else {
        val went = screen.moveTaskToBack(true)
        @Suppress("DEPRECATION")
        screen.overridePendingTransition(0, 0)
        went
      }
    }.onFailure { Log.w(TAG, "Call: stays (${it.javaClass.simpleName})") }.getOrDefault(false)
    val strip = OwnScreens.strip ?: return
    if (!gone) {
      going = false
      return strip.stays()
    }
    // With nothing but the call screen itself behind it, it waits until that has gone.
    fun go() {
      val now = SystemClock.uptimeMillis() - from
      if (strip.backed || OwnScreens.front !== screen && now > 48 || now > 340) strip.lands() else main.postDelayed(::go, 16)
    }
    go()
    seen(screen, from)
  }

  /** What is there now has been drawn: nothing is laid under the pill any more. */
  private fun seen(screen: Activity, from: Long) {
    val now = SystemClock.uptimeMillis() - from
    val front = OwnScreens.front
    val there = front !== screen && if (front != null) front.hasWindowFocus() else now > 260
    if (!there && now < 1000) {
      main.postDelayed({ seen(screen, from) }, 32)
      return
    }
    main.postDelayed({
      going = false
      OwnScreens.strip?.bares()
    }, 70)
  }

  private fun toHome(): Boolean {
    val own = LockScreenService.instance ?: return false
    own.startActivity(
      Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setPackage(own.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION).putExtra(RecentApps.QUIET, false),
      ActivityOptions.makeCustomAnimation(own, 0, 0).toBundle(),
    )
    return true
  }

  // ---- With the finger ----

  private class Pull(val x: Float, var y: Float, val home: Boolean) {
    var ours = false
    /** Its picture is there and lies over the page. */
    var held = false
    var asked = false
    /** It goes somewhere else. */
    var not = false
    var up = 0f
    var at = SystemClock.uptimeMillis()
    /** Lifted before the picture was there: whether it goes. */
    var ended: Boolean? = null
    val tracker: VelocityTracker = VelocityTracker.obtain()
  }
  private var pull: Pull? = null

  /** From JavaScript: a finger on the page goes up, and nothing on the page wants it. From here on it is followed on this side. */
  fun pulled() {
    val screen = OwnScreens.front
    if (over(screen) && !busy) pull?.let { if (!it.home) it.asked = true }
  }

  /** Every touch on the call screen's page. [stop]: it is the page's no more. */
  fun finger(screen: Activity, e: MotionEvent, stop: () -> Unit) {
    val d = screen.resources.displayMetrics.density
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> if (!busy) pull = Pull(e.rawX, e.rawY, home = false).also { it.tracker.addMovement(e) }
      MotionEvent.ACTION_MOVE -> {
        val p = pull?.takeIf { !it.home } ?: return
        p.tracker.addMovement(e)
        if (!p.ours) {
          if (!p.asked || p.not) return
          p.asked = false
          // It begins where the finger is now: no jump.
          p.y = e.rawY
          begins(p, screen, overHome)
          stop()
        }
        follows(p, d, e)
      }
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> pull?.takeIf { !it.home }?.let { ends(it, d, e, screen) }
    }
  }

  /** Every touch on the strip at the foot of the screen, while the call screen is in front ([HomeEdge]): the way home. */
  fun foot(e: MotionEvent) {
    val own = LockScreenService.instance ?: return
    val d = own.resources.displayMetrics.density
    if (e.actionMasked == MotionEvent.ACTION_DOWN) {
      if (!busy) pull = Pull(e.rawX, e.rawY, home = true).also { it.tracker.addMovement(e) }
      return
    }
    val p = pull?.takeIf { it.home } ?: return
    when (e.actionMasked) {
      MotionEvent.ACTION_MOVE -> {
        p.tracker.addMovement(e)
        if (!p.ours) {
          val up = (p.y - e.rawY) / d
          val aside = abs(e.rawX - p.x) / d
          if (aside > up && aside > START) p.not = true
          val screen = OwnScreens.front
          if (p.not || up < START || screen == null || !over(screen)) return
          begins(p, screen, home = true)
        }
        follows(p, d, e)
      }
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
        if (!p.ours && !p.not && e.actionMasked == MotionEvent.ACTION_UP && HomeEdge.isTap(e, p.x, p.y, d)) HomeEdge.pass(p.x, p.y)
        ends(p, d, e, OwnScreens.front?.takeIf(::isCall))
      }
    }
  }

  private fun begins(p: Pull, screen: Activity, home: Boolean) {
    p.ours = true
    behind(home) { back ->
      picture(screen) { shot ->
        // Something else has come in the meantime.
        if (shot == null || OwnScreens.front !== screen || OwnScreens.strip?.holds(shot, back, true, 1f) {} != true) {
          if (pull === p) pull = null
          if (p.ended == true) away(screen, p.home)
          return@picture
        }
        p.held = true
        OwnScreens.strip?.pulls(p.up)
        p.ended?.let { done(p, screen, it) }
      }
    }
  }

  private fun follows(p: Pull, d: Float, e: MotionEvent) {
    p.up = max(0f, (p.y - e.rawY) / d)
    p.at = SystemClock.uptimeMillis()
    if (p.held) OwnScreens.strip?.pulls(p.up)
  }

  private fun ends(p: Pull, d: Float, e: MotionEvent, screen: Activity?) {
    if (!p.ours) {
      p.tracker.recycle()
      pull = null
      return
    }
    // The end of a finger that was taken away says nothing of where it was.
    if (e.actionMasked == MotionEvent.ACTION_UP) {
      p.tracker.addMovement(e)
      p.up = max(0f, (p.y - e.rawY) / d)
    }
    p.tracker.computeCurrentVelocity(1000)
    val speed = p.tracker.yVelocity / d
    p.tracker.recycle()
    val goes = speed < 250 && (p.up > ENOUGH || p.up > 12 && speed < FLICK)
    if (!p.held) p.ended = goes else if (screen != null) done(p, screen, goes) else {
      pull = null
      OwnScreens.strip?.lands()
      OwnScreens.strip?.bares()
    }
  }

  private fun done(p: Pull, screen: Activity, goes: Boolean) {
    pull = null
    if (goes) away(screen, p.home) else OwnScreens.strip?.stays()
  }

  // ---- Android itself takes it away: the phone's own swipe or button for home ----

  private var leftOne: Activity? = null
  private var leftAt = 0L
  private var homeAt = 0L
  private var shot: Island.Page? = null

  /** The call screen comes. [home]: over the home screen. */
  fun comes(home: Boolean) {
    overHome = home
  }

  /** The call screen has paused. */
  fun left(screen: Activity) {
    if (busy || screen.isFinishing || !may() || !calls(screen)) return
    if (screen.getSystemService(PowerManager::class.java)?.isInteractive != true) return
    leftOne = screen
    leftAt = SystemClock.uptimeMillis()
    shot = null
    picture(screen) {
      if (leftOne !== screen || it == null) return@picture
      shot = it
      // The pill may have told of the call already, without the caller's picture.
      OwnScreens.strip?.reread()
      flies()
    }
  }

  /** The home screen is in front. */
  fun homeCame() {
    homeAt = SystemClock.uptimeMillis()
    flies()
  }

  private fun flies() {
    val now = SystemClock.uptimeMillis()
    val picture = shot ?: return
    if (leftOne == null || now - leftAt > 700 || now - homeAt > 700 || busy || !may()) return
    leftOne = null
    shot = null
    // The phone has made it smaller already on its way.
    val strip = OwnScreens.strip ?: return
    strip.holds(picture, null, false, 0.62f) { strip.lands() }
  }

  /** A call is on, by the notification of the launcher's own phone app. */
  private fun calls(context: Context) = runCatching {
    context.getSystemService(NotificationManager::class.java).activeNotifications.any {
      it.notification.category == Notification.CATEGORY_CALL && it.isOngoing
    }
  }.getOrDefault(false)

  // ---- Out of the pill ----

  /** Whether a tap on this one brings the launcher's own call screen, and the pill can grow into that. */
  fun opens(a: Act) = a.call && a.app == RecentsOverride.DIALER && may() && !busy && !isCall(OwnScreens.front)

  /** What the call screen will look like; only its night sky and the caller where it has changed since. [same]: it opens as it was. */
  fun pageOf(a: Act, same: Boolean): Island.Page {
    val known = page?.takeIf { whose == a.title }
    if (same && known != null && a.rings == rang) return known
    val at = spots[same && a.rings]
    return Island.Page(null, known?.face?.takeIf { at != null }, at)
  }

  /** The call screen was asked for: the pill fills the screen until that is drawn. */
  fun awaited(rings: Boolean) {
    val from = SystemClock.uptimeMillis()
    fun look() {
      val now = SystemClock.uptimeMillis() - from
      val screen = OwnScreens.front?.takeIf(::isCall)
      if (screen != null && drawn(screen) || now > 1800) {
        screen?.window?.peekDecorView()?.let { whole -> placeOf(whole)?.let { spots[rings] = parts(it, whole.width) } }
        if (screen == null) Log.w(TAG, "Call: its screen did not come in time")
        main.postDelayed({ OwnScreens.strip?.clears() }, if (screen == null) 0 else 60)
      } else main.postDelayed(::look, 24)
    }
    look()
  }

  /** React Native draws its page a moment after its window is there. */
  private fun drawn(screen: Activity): Boolean {
    val whole = screen.window?.peekDecorView() ?: return false
    if (!screen.hasWindowFocus()) return false
    if (faceOn(whole)?.let { it.height > 0 } == true) return true
    // With the keypad open there is no picture of the caller.
    var root: View? = screen.findViewById<ViewGroup>(android.R.id.content)
    repeat(5) { root = (root as? ViewGroup)?.getChildAt(0) }
    return root != null && root!!.height > 0 && SystemClock.uptimeMillis() - OwnScreens.since > 400
  }
}
