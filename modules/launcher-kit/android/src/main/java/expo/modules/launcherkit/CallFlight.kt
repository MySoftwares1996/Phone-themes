package expo.modules.launcherkit

import android.annotation.SuppressLint
import android.app.Activity
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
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
import kotlin.math.max

/**
 * The call screen goes into the black pill as it is left, and comes out of the pill's bar as that is tapped (the owner's yes to
 * the preview, 31 Dec). The pill itself does the moving ([Island]): it is laid over the whole screen with a picture of the call
 * screen in it, the real one goes from under it, and it draws itself together round the camera. The way back is the same, with
 * the real one coming under it once it fills the screen.
 *
 * A finger at the foot of the screen is followed by [RecentApps], as over any other app: a phone may keep that finger to itself, and
 * all that is known of that is there. In the owner's film of 31 Dec the phone made the page small first, and then this did it again.
 *
 * Where the pill is not there (the bar switched off, the phone locked, on its side, or without animations) nothing of this
 * happens, and the call screen comes and goes as Android has it. `callFlight` in the tuning switches it off.
 */
internal object CallFlight {
  private const val TAG = "PhoneThemes"
  /** The call screen by the name of an app, for recent apps: it is on no list. */
  const val NAME = "launcherkit.call"
  /** The ground of the page (InCall.tsx). */
  const val NIGHT = 0xFF061A33.toInt()
  /** So long after a page has come, or gone, the phone's own movement of it is over, whatever it was asked for. */
  private const val SETTLED = 460L
  /**
   * Home sooner than this after the call screen: it is on its way still, and goes on into the pill. Later, the phone has closed it in its
   * own way already, or something else was in between (recent apps), and it would go a second time (the owner's film of 1 January, 12:29 pm).
   */
  private const val AT_ONCE = 240L
  /** The sky of the page goes on: so often the picture of it is made anew, while it is in front. */
  private const val ANEW = 5000L
  /** The caller's picture on the page, by the name it has in JavaScript. */
  private const val FACE = "call-face"
  /** What stands under the name there: how long the call has lasted. */
  private const val LINE = "call-line"
  /** In dp: so far up a finger must go for the page to go with it. */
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

  /** The home screen lay behind the call screen as that came; or else this app. */
  private var overHome = false
  private var overApp: String? = null
  /** It goes into the pill: from now on the call is told of there, though its screen is still the one in front. */
  @Volatile var lands = false
    private set
  private val landed = Runnable { lands = false; OwnScreens.strip?.reread() }
  /** The call was on the screen before, and comes back to it. */
  val comesBack get() = page != null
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
  private fun picture(screen: Activity, plain: ((Bitmap) -> Unit)? = null, then: (Island.Page?) -> Unit) {
    val whole = screen.window?.peekDecorView()
    if (whole == null || whole.width <= 0 || whole.height < whole.width || !whole.isAttachedToWindow) return then(null)
    val at = placeOf(whole)
    val line = lineOf(whole)
    val copy = runCatching { Bitmap.createBitmap(whole.width, whole.height, Bitmap.Config.ARGB_8888) }.getOrNull() ?: return then(null)
    runCatching {
      PixelCopy.request(screen.window, copy, { result ->
        if (result != PixelCopy.SUCCESS) return@request then(null)
        painter.execute {
          // As it is, before the caller's picture is taken out of it.
          if (plain != null) runCatching { copy.copy(Bitmap.Config.HARDWARE, false) }.getOrNull()?.let { main.post { plain(it) } }
          val face = at?.let { runCatching { round(copy, it) }.getOrNull() }
          val fast = runCatching { copy.copy(Bitmap.Config.HARDWARE, false) }.getOrNull() ?: copy
          val later = if (line == null || fast === copy) null else runCatching { without(copy, line).copy(Bitmap.Config.HARDWARE, false) }.getOrNull()
          val made = Island.Page(fast, face, at?.takeIf { face != null }?.let { parts(it, copy.width) }, later = later)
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

  /** The words under the name, where they can be seen. */
  private fun lineOf(whole: View): Rect? {
    val line = runCatching { ReactFindViewUtil.findView(whole, LINE) }.getOrNull()?.takeIf { it.width > 0 && it.height > 0 && it.isShown } ?: return null
    val a = IntArray(2).also(line::getLocationInWindow)
    val room = (6 * whole.resources.displayMetrics.density).toInt()
    val at = Rect(a[0] - room, a[1] - room, a[0] + line.width + room, a[1] + line.height + room)
    return at.takeIf { it.left >= 0 && it.top >= 0 && it.right <= whole.width && it.bottom <= whole.height }
  }

  /** What stands [at] there is gone, as if only the sky were there: each line of the picture goes softly from its one side to the other. */
  private fun without(whole: Bitmap, at: Rect): Bitmap {
    val wide = at.width()
    val row = IntArray(wide)
    for (y in at.top until at.bottom) {
      whole.getPixels(row, 0, wide, at.left, y, wide, 1)
      val a = row[0]
      val b = row[wide - 1]
      for (x in 0 until wide) {
        val k = x / (wide - 1f)
        row[x] = Color.rgb((Color.red(a) + (Color.red(b) - Color.red(a)) * k).toInt(), (Color.green(a) + (Color.green(b) - Color.green(a)) * k).toInt(), (Color.blue(a) + (Color.blue(b) - Color.blue(a)) * k).toInt())
      }
      whole.setPixels(row, 0, wide, at.left, y, wide, 1)
    }
    return whole
  }

  /**
   * The page as it was a moment ago, without its time, for a finger that the phone has kept to itself: of that one the theme hears late, and
   * until there was a new picture the whole screen was empty and dark (the owner's film of 1 January).
   */
  var known: Bitmap? = null
    private set
  private var rung: Boolean? = null
  private val early = Runnable {
    val screen = OwnScreens.front ?: return@Runnable
    val whole = screen.window?.peekDecorView() ?: return@Runnable
    if (!over(screen)) return@Runnable
    next()
    if (busy || Build.VERSION.SDK_INT < 26 || whole.width <= 0 || whole.height < whole.width || !drawn(screen)) return@Runnable
    // At the ear the screen is off, and nobody will swipe.
    if (screen.getSystemService(PowerManager::class.java)?.isInteractive != true) return@Runnable
    val line = lineOf(whole)
    runCatching {
      val copy = Bitmap.createBitmap(whole.width, whole.height, Bitmap.Config.ARGB_8888)
      PixelCopy.request(screen.window, copy, { result ->
        if (result == PixelCopy.SUCCESS) painter.execute {
          val made = runCatching { (if (line != null) without(copy, line) else copy).copy(Bitmap.Config.HARDWARE, false) }.getOrNull()
          main.post { if (OwnScreens.front === screen) known = made }
        }
      }, main)
    }
  }
  private fun next() { main.postDelayed(early, ANEW) }
  /** The call screen has come, or shows something else from now on. */
  fun changes() {
    main.removeCallbacks(early)
    main.postDelayed(early, 1300)
  }
  /** What the notification of the call says: whether it rings. Answered, the page is another one. */
  fun tells(rings: Boolean) {
    if (rung == rings) return
    rung = rings
    known = null
    changes()
  }

  /** For recent apps, which lays it over the page under the finger: the page as it is, and [card] a moment later. */
  fun pictured(screen: Activity, then: (Bitmap?) -> Unit) {
    var told = false
    picture(screen, { told = true; then(it) }) { if (!told) then(it?.picture) }
  }

  /** That page, for the pill. */
  fun card(): Island.Page? = page?.takeIf { SystemClock.uptimeMillis() - takenAt < 20_000 }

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
    if ((page != null || this.known != null) && !going && !OwnScreens.callScreen && SystemClock.uptimeMillis() - takenAt > 4000) forget()
  }

  private fun forget() {
    page = null
    known = null
    rung = null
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
      behind { back ->
        picture(screen) { shot ->
          val strip = OwnScreens.strip
          if (shot == null || strip?.holds(shot, back, true, 1f) { away(screen) } != true) away(screen)
        }
      }
    }
    return true
  }

  /** It is on its way into the pill: the call is to stand there as it lands, with its own time. */
  fun goes() {
    going = true
    goingAt = SystemClock.uptimeMillis()
    main.removeCallbacks(landed)
    main.postDelayed(landed, 1600)
    if (!lands) {
      lands = true
      OwnScreens.strip?.reread()
    }
  }

  /**
   * What will be seen behind it, as it looked last: the home screen, or the app the call came over. The phone moves the real page
   * aside in its own way, whatever it is asked for (ColorOS), and that is not to be seen beside the one that goes into the pill.
   */
  private fun behind(then: (Bitmap?) -> Unit) {
    if (overHome) return RecentApps.homePicture(then)
    val own = LockScreenService.instance
    then(overApp?.let { name -> own?.let { runCatching { RecentList.one(it, name)?.face }.getOrNull() } })
  }

  /** The real page goes, unseen, and the pill draws itself together: to what was there before the call. */
  private fun away(screen: Activity) {
    goes()
    val from = SystemClock.uptimeMillis()
    val gone = runCatching {
      val went = screen.moveTaskToBack(true)
      @Suppress("DEPRECATION")
      screen.overridePendingTransition(0, 0)
      went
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
    val there = front !== screen && now >= SETTLED && (front == null || front.hasWindowFocus())
    if (!there && now < 1000) {
      main.postDelayed({ seen(screen, from) }, 32)
      return
    }
    main.postDelayed({
      going = false
      OwnScreens.strip?.bares()
    }, 70)
  }

  // ---- With the finger ----

  private class Pull(var y: Float) {
    var ours = false
    /** Its picture is there and lies over the page. */
    var held = false
    var asked = false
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
    if (over(screen) && !busy) pull?.asked = true
  }

  /** Every touch on the call screen's page. [stop]: it is the page's no more. */
  fun finger(screen: Activity, e: MotionEvent, stop: () -> Unit) {
    val d = screen.resources.displayMetrics.density
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> if (!busy) pull = Pull(e.rawY).also { it.tracker.addMovement(e) }
      MotionEvent.ACTION_MOVE -> {
        val p = pull ?: return
        p.tracker.addMovement(e)
        if (!p.ours) {
          if (!p.asked) return
          p.asked = false
          // It begins where the finger is now: no jump.
          p.y = e.rawY
          begins(p, screen)
          stop()
        }
        follows(p, d, e)
      }
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> pull?.let { ends(it, d, e, screen) }
    }
  }

  private fun begins(p: Pull, screen: Activity) {
    p.ours = true
    behind { back ->
      picture(screen) { shot ->
        // Something else has come in the meantime.
        if (shot == null || OwnScreens.front !== screen || OwnScreens.strip?.holds(shot, back, true, 1f) {} != true) {
          if (pull === p) pull = null
          if (p.ended == true) away(screen)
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
    if (goes) away(screen) else OwnScreens.strip?.stays()
  }

  // ---- Android itself takes it away: the phone's own swipe or button for home ----

  private var leftOne: Activity? = null
  private var leftAt = 0L
  private var homeAt = 0L
  private var shot: Island.Page? = null

  /** The call screen comes. [home]: over the home screen; else over [app], where that is known. */
  fun comes(home: Boolean, app: String?) {
    overHome = home
    overApp = app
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
    if (leftOne == null || homeAt - leftAt > AT_ONCE || now - leftAt > 700 || now - homeAt > 700 || busy || !may()) return
    leftOne = null
    shot = null
    goes()
    // The phone has made it smaller already on its way. The home screen's picture hides what the phone still does with it.
    RecentApps.homePicture { back ->
      val strip = OwnScreens.strip
      if (strip?.holds(picture, back, back != null, 0.62f) { strip.lands() } != true) { going = false; return@homePicture }
      main.postDelayed({ going = false; strip.bares() }, SETTLED)
    }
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
    // Without the time it had then: that is seen once the page itself can be pictured.
    if (same && known != null && a.rings == rang) return if (known.later == null) known else Island.Page(known.later, known.face, known.at)
    val at = spots[same && a.rings]
    return Island.Page(null, known?.face?.takeIf { at != null }, at)
  }

  /**
   * The call screen was asked for: the pill fills the screen until that is drawn, and until the phone has done moving it. As soon as
   * the real page can be pictured, it looks like that one: its time, and what has changed since.
   */
  fun awaited(rings: Boolean) {
    val from = SystemClock.uptimeMillis()
    val slow = LockScreenService.instance?.let { RecentList.tune(it).optDouble("patience", 1.0) } ?: 1.0
    main.removeCallbacks(landed)
    lands = false
    var worn = false
    fun look() {
      val now = SystemClock.uptimeMillis() - from
      val screen = OwnScreens.front?.takeIf(::isCall)
      val there = screen != null && drawn(screen)
      if (there && !worn) {
        worn = true
        picture(screen!!) { it?.let { page -> OwnScreens.strip?.wears(page) } }
      }
      if (there && SystemClock.uptimeMillis() - OwnScreens.since >= SETTLED * slow || now > 1800) {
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
