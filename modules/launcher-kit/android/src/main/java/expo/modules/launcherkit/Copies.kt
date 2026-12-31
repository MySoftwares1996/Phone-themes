package expo.modules.launcherkit

import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.LauncherActivityInfo
import android.content.pm.LauncherApps
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.os.UserHandle
import android.os.UserManager
import android.util.Log
import java.util.concurrent.Executors

/**
 * The same app a second time, with an account of its own (OPPO's "App Cloner", others' "Dual apps"), and work apps. They live in
 * another profile of the phone under the same package name: that name alone does not tell the two apart. Everywhere in the launcher,
 * in JavaScript too, such an app goes by "<package>@<serial number of its profile>", and the person's own by its package.
 */
internal object Copies {
  private const val TAG = "PhoneThemes"
  /** A page that comes so soon after an app was opened here is that one's. */
  private const val ASKED_MS = 10_000L
  /** Android notes who is in front a moment after it has told of the page: looked at twice. */
  private val LOOKS_MS = longArrayOf(160, 900)
  /** The numbers that phones' makers give the profile for second copies. Not every phone lists it with its other profiles. */
  private val MAKERS = intArrayOf(999, 95, 128, 666)

  private val main = Handler(Looper.getMainLooper())
  /** Asks Android, which may take a moment: never where the launcher is drawn. */
  private val asks by lazy { Executors.newSingleThreadExecutor() }

  /** Its name for Android. */
  fun packageOf(id: String) = id.substringBefore('@')
  fun isOne(id: String) = '@' in id

  // ---- Which there are ----

  /** [told]: the phone lists it by itself. */
  private class Profile(val user: UserHandle, val serial: Long, val told: Boolean)

  private fun profiles(context: Context): List<Profile> {
    val me = Process.myUserHandle()
    val users = context.getSystemService(UserManager::class.java) ?: return emptyList()
    val told = runCatching { users.userProfiles }.getOrDefault(emptyList()).toSet() +
      if (Build.VERSION.SDK_INT >= 26) runCatching { context.getSystemService(LauncherApps::class.java).profiles }.getOrDefault(emptyList()) else emptyList()
    val more = MAKERS.map { UserHandle.getUserHandleForUid(it * 100_000) } - told
    return (told.map { it to true } + more.map { it to false }).filter { it.first != me }
      .map { (user, listed) -> Profile(user, runCatching { users.getSerialNumberForUser(user) }.getOrDefault(-1L), listed) }
      .filter { it.serial >= 0 }
  }

  /** Every app with an icon in the phone's other profiles, under the name it has here. */
  fun all(context: Context): List<Pair<String, LauncherActivityInfo>> {
    val apps = context.getSystemService(LauncherApps::class.java) ?: return emptyList()
    return profiles(context).flatMap { profile ->
      runCatching { apps.getActivityList(null, profile.user) }.getOrNull().orEmpty()
        // One that the phone says nothing of may hold parts of the phone itself too: those are nobody's second copy.
        .filter { profile.told || it.applicationInfo.flags and ApplicationInfo.FLAG_SYSTEM == 0 }
        .map { "${it.componentName.packageName}@${profile.serial}" to it }
    }.distinctBy { it.first }
  }

  /** The profile it lives in; null for the person's own app, and for one whose profile is gone. */
  fun userOf(context: Context, id: String): UserHandle? {
    if (!isOne(id)) return null
    val serial = id.substringAfterLast('@').toLongOrNull() ?: return null
    return runCatching { context.getSystemService(UserManager::class.java)?.getUserForSerialNumber(serial) }.getOrNull()
  }

  /** The name here of an app that Android tells of with its profile, as with a notification. */
  fun idOf(context: Context, name: String, user: UserHandle?): String {
    if (user == null || user == Process.myUserHandle()) return name
    // A notification for everyone on the phone has no profile, and none has a number then.
    val serial = runCatching { context.getSystemService(UserManager::class.java)?.getSerialNumberForUser(user) }.getOrNull() ?: -1L
    return if (serial < 0) name else "$name@$serial"
  }

  /** Its first page; null where there is none any more. */
  fun page(context: Context, id: String): LauncherActivityInfo? {
    val user = userOf(context, id) ?: return null
    return runCatching { context.getSystemService(LauncherApps::class.java)?.getActivityList(packageOf(id), user)?.firstOrNull() }.getOrNull()
  }

  /** Opens it in its own profile, or brings it to the front. */
  fun start(context: Context, id: String, options: Bundle?, icon: Rect? = null): Boolean {
    val page = page(context, id) ?: return false
    opens(id)
    context.getSystemService(LauncherApps::class.java).startMainActivity(page.componentName, page.user, icon, options)
    return true
  }

  /** Android's own page about it. */
  fun details(context: Context, id: String, options: Bundle?): Boolean {
    val page = page(context, id) ?: return false
    context.getSystemService(LauncherApps::class.java).startAppDetailsActivity(page.componentName, page.user, null, options)
    return true
  }

  // ---- Which one is in front ----

  /** The names of an app's copies, by its package. */
  @Volatile private var twins: Map<String, List<String>> = emptyMap()
  private var watching = false

  /** Looks for them now, and again whenever an app comes or goes in any profile. */
  fun watch(context: Context) {
    val app = context.applicationContext
    val read = Runnable { asks.execute { runCatching { all(app).map { it.first }.groupBy(::packageOf) }.onSuccess { twins = it } } }
    main.post(read)
    if (watching) return
    val soon = { main.removeCallbacks(read); main.postDelayed(read, 1500); Unit }
    watching = runCatching {
      app.getSystemService(LauncherApps::class.java).registerCallback(object : LauncherApps.Callback() {
        override fun onPackageRemoved(name: String?, user: UserHandle?) = soon()
        override fun onPackageAdded(name: String?, user: UserHandle?) = soon()
        override fun onPackageChanged(name: String?, user: UserHandle?) = soon()
        override fun onPackagesAvailable(names: Array<out String>?, user: UserHandle?, again: Boolean) = soon()
        override fun onPackagesUnavailable(names: Array<out String>?, user: UserHandle?, again: Boolean) = soon()
      }, main)
    }.isSuccess
  }

  fun has(name: String) = twins.containsKey(name)

  /** What was opened from here last, and when. */
  @Volatile private var asked: String? = null
  @Volatile private var askedAt = 0L
  /** The app in front under its full name, and whether that is certain by now. */
  @Volatile private var front: String? = null
  @Volatile private var sure = true
  private var turn = 0
  /** This phone counts the use of a copy as that of the person's own app: what it says does not tell the two apart. */
  private var mixed = false

  /** This one is asked for now: the next page under that package is its. */
  fun opens(id: String) {
    askedAt = SystemClock.uptimeMillis()
    asked = id
  }

  /** The full name of the app in front, of which only the package is known. */
  fun inFront(name: String?): String? = name?.let { n -> front?.takeIf { packageOf(it) == n } } ?: name
  /** The same, as soon as it is certain: a picture is not to be kept under the name of the other one. */
  fun known(name: String?): String? = inFront(name)?.takeIf { sure || !has(packageOf(it)) }

  /**
   * A page of [name] came to the front: whose? Android's list of what was used knows only the person's own apps. So where that says
   * that the own one is not in front, it is the copy.
   */
  fun came(own: Context, name: String) {
    // What it says of an app without a copy changes nothing: a keyboard tells of a page as well, and lies over the copy.
    val ids = twins[name] ?: return
    val mine = ++turn
    val wanted = asked?.takeIf { packageOf(it) == name && SystemClock.uptimeMillis() - askedAt < ASKED_MS }
    val since = System.currentTimeMillis() - (SystemClock.uptimeMillis() - askedAt)
    sure = false
    (wanted ?: inFront(name))?.let { tells(own, it, certain = wanted != null) }
    LOOKS_MS.forEach { late ->
      val last = late == LOOKS_MS.last()
      main.postDelayed({
        if (mine == turn) asks.execute {
          val at = runCatching { RecentsOverride.inFrontSince(own, name) }.getOrNull()
          main.post { if (mine == turn) decides(own, name, ids, wanted, at, since, last) }
        }
      }, late)
    }
  }

  /** [at]: since when the person's own one is in front, 0 when nothing of their own is, -1 when that is another app, null when nobody knows. */
  private fun decides(own: Context, name: String, ids: List<String>, wanted: String?, at: Long?, since: Long, last: Boolean) {
    val copy = wanted?.takeIf(::isOne)
    if (at != null && at > 0 && copy != null && at >= since && !mixed) {
      mixed = true
      Log.w(TAG, "copies: this phone counts them as one app")
    }
    val found = when {
      at == null || mixed -> wanted ?: inFront(name) ?: name
      // Two halves of a screen, or a question of Android's over it: that says nothing of this one.
      at < 0 -> if (!last) return else wanted ?: inFront(name) ?: name
      // The copy was asked for, and the own one is still there: it is on its way.
      at > 0 -> if (copy != null && !last) return else name
      wanted == name && !last -> return
      else -> copy ?: front?.takeIf { it in ids } ?: ids.first()
    }
    if (last || at != null) sure = true
    tells(own, found, certain = true)
  }

  /** The launcher has brought this one, whatever Android has said by now. */
  fun lands(own: Context, id: String) {
    if (!has(packageOf(id))) return
    turn++
    sure = true
    tells(own, id, certain = true)
  }

  private fun tells(own: Context, id: String, certain: Boolean) {
    if (certain && isOne(id)) RecentsOverride.used(own, id)
    val before = front
    if (id == before) return
    front = id
    // One copy after the other: for the bar it is the same app, but the card is another one's.
    if (before != null && packageOf(before) == packageOf(id)) OwnScreens.strip?.copied()
    if (isOne(id)) Log.i(TAG, "copies: a second one is in front")
  }

  // ---- How it is told apart by eye ----

  /** A small blue "2" in the lower right corner of an icon [size] wide, [off] its edges in parts of that. */
  fun badge(canvas: Canvas, size: Float, off: Float = 0.02f) {
    val r = size * 0.17f
    val cx = size - r - size * off
    val cy = cx
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    paint.color = Color.WHITE
    canvas.drawCircle(cx, cy, r, paint)
    paint.color = 0xFF0A84FF.toInt()
    canvas.drawCircle(cx, cy, r * 0.84f, paint)
    paint.color = Color.WHITE
    paint.textAlign = Paint.Align.CENTER
    paint.textSize = r * 1.15f
    paint.isFakeBoldText = true
    canvas.drawText("2", cx, cy - (paint.descent() + paint.ascent()) / 2, paint)
  }
}
