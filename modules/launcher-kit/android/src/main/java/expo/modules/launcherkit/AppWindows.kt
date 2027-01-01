package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.app.ActivityOptions
import android.content.Intent
import android.content.res.Resources
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import android.widget.Toast
import java.util.concurrent.Executors
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit
import kotlin.math.abs

/**
 * The phone's own list of recent apps, which lies open under the launcher's. Android lets no other app close an app, lock it
 * against the phone's cleaner or put it into a window, but its buttons can be pressed there. Nothing depends on it: a phone
 * whose list looks different only does what an app may do by itself.
 */
internal object PhoneList {
  private const val TAG = "PhoneThemes"
  /** Whose list it is, as it told when it opened, and as Android itself has been told by the phone's maker. */
  @Volatile var name: String? = null
  val known: String? by lazy {
    runCatching { Resources.getSystem().run { getString(getIdentifier("config_recentsComponentName", "string", "android")) }.substringBefore('/') }.getOrNull()?.takeIf { it.contains('.') }
  }
  private val worker by lazy { Executors.newSingleThreadExecutor() }

  fun run(what: () -> Unit) = worker.execute { runCatching(what).onFailure { Log.w(TAG, "recents: the phone's own list (${it.javaClass.simpleName})") } }

  private fun roots(service: AccessibilityService): List<AccessibilityNodeInfo> =
    service.windows.filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION }.mapNotNull { it.root }.filter { it.packageName?.toString() == name }

  private fun all(service: AccessibilityService): List<AccessibilityNodeInfo> {
    val found = ArrayList<AccessibilityNodeInfo>()
    for (root in roots(service)) {
      var i = found.size
      found += root
      while (i < found.size && found.size < 700) {
        val n = found[i++]
        for (k in 0 until n.childCount) n.getChild(k)?.let { found += it }
      }
    }
    return found
  }

  private fun words(n: AccessibilityNodeInfo) = listOfNotNull(n.text, n.contentDescription).joinToString(" ").trim()
  private fun place(n: AccessibilityNodeInfo) = Rect().also { n.getBoundsInScreen(it) }
  private fun up(n: AccessibilityNodeInfo, most: Int) = generateSequence(n) { it.parent }.take(most)

  private fun closer(n: AccessibilityNodeInfo): AccessibilityNodeInfo.AccessibilityAction? = n.actionList.firstOrNull { a ->
    a.id == AccessibilityNodeInfo.ACTION_DISMISS || a.label?.let { Regex("^(close|dismiss|remove|clear)", RegexOption.IGNORE_CASE).containsMatchIn(it) } == true
  }

  /** Waits until its cards are there, or for so long. */
  fun laid(service: AccessibilityService, most: Long) {
    val end = SystemClock.uptimeMillis() + most
    while (SystemClock.uptimeMillis() < end && runCatching { all(service).none { closer(it) != null } }.getOrDefault(true)) SystemClock.sleep(70)
  }

  /** The [at]-th of these from the right, where the newest one is; -1: there is only one of that name. Null: that one is not to be seen. */
  private fun one(cards: List<AccessibilityNodeInfo>, at: Int): AccessibilityNodeInfo? =
    if (at < 0) cards.firstOrNull() else cards.distinct().filter { !place(it).isEmpty }.sortedByDescending { place(it).centerX() }.getOrNull(at)

  /** Really closed: its card is taken off the phone's own list. [at]: which one of that name (RecentApps.place). */
  fun close(service: AccessibilityService, label: String, at: Int = -1): Boolean {
    // Never that of an app whose name only begins alike.
    val others = RecentList.longer(label)
    val card = all(service).filter { n -> words(n).let { w -> w.contains(label, true) && others.none { w.contains(it, true) } } }.mapNotNull { n -> up(n, 5).firstOrNull { closer(it) != null } }.let { one(it, at) }
    val ok = card != null && card.performAction(closer(card)!!.id)
    Log.w(TAG, "recents: phone's own card ${if (ok) "closed" else if (card == null) "not found" else "stays"}")
    return ok
  }

  fun closeAll(service: AccessibilityService): Boolean {
    val button = all(service).firstOrNull { n -> n.isVisibleToUser && Regex("(clear|close)[ _]?all", RegexOption.IGNORE_CASE).let { it.containsMatchIn(words(n)) || it.containsMatchIn(n.viewIdResourceName ?: "") } }
    val press = button?.let { b -> up(b, 3).firstOrNull { it.isClickable } }
    val ok = press?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
    Log.w(TAG, "recents: phone's own Close all ${if (ok) "pressed" else "not found"}")
    return ok
  }

  /** A tap on that app's card on the phone's own list. */
  fun press(service: AccessibilityService, label: String, at: Int = -1): Boolean {
    val others = RecentList.longer(label)
    val card = all(service).filter { n -> !place(n).isEmpty && words(n).let { w -> w.contains(label, true) && others.none { w.contains(it, true) } } }
      .mapNotNull { n -> up(n, 5).firstOrNull { it.isClickable } }.let { one(it, at) }
    val ok = card?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
    Log.w(TAG, "recents: phone's own card ${if (ok) "pressed" else if (card == null) "not found" else "not pressed"}")
    return ok
  }

  /** Opens the menu of that app's card on the phone's own list, and presses [what] in it. */
  fun menu(service: AccessibilityService, label: String, what: String, which: Int = -1): Boolean {
    val d = service.resources.displayMetrics.density
    val wide = service.resources.displayMetrics.widthPixels
    // Its name over the card; one that is out of sight is brought in first.
    var title: AccessibilityNodeInfo? = null
    val others = RecentList.longer(label)
    for (k in 0..6) {
      val named = all(service).filter { n -> words(n).equals(label, true) || n.contentDescription?.toString()?.let { w -> w.startsWith(label, true) && others.none { w.startsWith(it, true) } } == true }
      title = if (which < 0) named.minByOrNull { abs(place(it).centerX() - wide / 2) } else {
        // Its icon and its name are two of one card: what lies close together counts once.
        val across = named.filter { !place(it).isEmpty }.sortedByDescending { place(it).centerX() }
        across.filterIndexed { i, n -> i == 0 || place(across[i - 1]).centerX() - place(n).centerX() > wide / 4 }.getOrNull(which)
      }
      if (title != null && place(title).let { it.centerX() in 0..wide && !it.isEmpty }) break
      if (title?.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_SHOW_ON_SCREEN.id) != true) {
        all(service).firstOrNull { it.isScrollable }?.performAction(if (k < 4) AccessibilityNodeInfo.ACTION_SCROLL_FORWARD else AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD) ?: break
      }
      SystemClock.sleep(260)
    }
    if (title == null) return false.also { Log.w(TAG, "recents: phone's own card not found for its menu") }
    val at = place(title)
    // The three dots are on the name's line; on other phones the icon or the name itself opens the menu.
    val near = all(service).filter { n ->
      val p = place(n)
      n.isClickable && !p.isEmpty && p.height() < 84 * d && p.width() < wide * 0.8 && (abs(p.centerY() - at.centerY()) < 34 * d || p.centerY() in at.top..(at.top + (60 * d).toInt())) && p.centerX() in 0..wide
    }.sortedWith(compareBy({ !Regex("more|menu|option|setting", RegexOption.IGNORE_CASE).containsMatchIn(words(it) + (it.viewIdResourceName ?: "")) }, { -place(it).centerX() }))
    val wanted = Regex("^${Regex.escape(what)}", RegexOption.IGNORE_CASE)
    fun press(): Boolean {
      val entry = all(service).firstOrNull { wanted.containsMatchIn(words(it)) && !place(it).isEmpty } ?: return false
      return up(entry, 4).firstOrNull { it.isClickable }?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
    }
    for (button in near.take(3)) {
      if (!button.performAction(AccessibilityNodeInfo.ACTION_CLICK)) continue
      for (k in 0..5) {
        SystemClock.sleep(110)
        if (press()) return true.also { Log.w(TAG, "recents: \"$what\" pressed in the phone's own menu") }
      }
    }
    Log.w(TAG, "recents: \"$what\" not found in the phone's own menu (${near.size} buttons)")
    // A menu that was opened for nothing is closed again. Without one, Back would close the whole list.
    if (all(service).any { n -> !place(n).isEmpty && Regex("^(app info|split|lock|unlock)", RegexOption.IGNORE_CASE).containsMatchIn(words(n)) }) near.firstOrNull()?.performAction(AccessibilityNodeInfo.ACTION_CLICK)
    return false
  }
}

/** An app in a window of its own, or two beside each other. Which way a phone allows is only known once it was tried. */
internal object AppWindows {
  private const val TAG = "PhoneThemes"
  private val main = Handler(Looper.getMainLooper())
  /** The small windows of OPPO, OnePlus and realme phones, and Android's own. */
  private const val OPLUS = 100
  private const val FREE = 5

  fun tell(service: AccessibilityService, words: String) = main.post { runCatching { Toast.makeText(service, words, Toast.LENGTH_LONG).show() } }

  /**
   * Beside another app Android opens one only for a page, never for a service: from Android 12L on it passes over that wish, and
   * the app comes as a whole. The home screen asks for it, which lies behind everything.
   */
  private fun asked(service: AccessibilityService, intent: Intent, how: Bundle) {
    val page = OwnScreens.homePage ?: return service.startActivity(intent, how)
    val asks = FutureTask { page.startActivity(intent, how) }
    main.post(asks)
    asks.get((4000 * patience).toLong(), TimeUnit.MILLISECONDS)
  }

  private fun start(service: AccessibilityService, app: Recent, mode: Int, place: Rect?, more: Int = 0): Boolean = runCatching {
    val options = ActivityOptions.makeCustomAnimation(service, 0, 0)
    if (place != null && Build.VERSION.SDK_INT >= 24) options.launchBounds = place
    val how = options.toBundle()
    if (mode != 0) how.putInt("android.activity.windowingMode", mode)
    if (Copies.isOne(app.name)) return Copies.start(service, app.name, how)
    val intent = RecentList.opener(service, app.name) ?: return false
    Copies.opens(app.name)
    if (more == 0) service.startActivity(intent, how) else asked(service, intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or more), how)
  }.onFailure { Log.w(TAG, "recents: window mode $mode refused (${it.javaClass.simpleName})") }.isSuccess

  /** A slow phone takes longer for all of it: how many times (`recentsTune`). */
  @Volatile private var patience = 1f
  fun patience(context: android.content.Context) { patience = RecentList.tune(context).optDouble("patience", 1.0).toFloat() }

  /** Looked for until it is there, or for this long. Away from the main thread. */
  private fun until(time: Long, met: () -> Boolean): Boolean {
    val end = SystemClock.uptimeMillis() + (time * patience).toLong()
    while (SystemClock.uptimeMillis() < end) {
      if (runCatching(met).getOrDefault(false)) return true
      SystemClock.sleep(90)
    }
    return false
  }

  private fun packageOf(service: AccessibilityService, app: Recent) = if (OwnApps.isOne(app.name)) service.packageName else Copies.packageOf(app.name)

  fun float(service: LockScreenService, app: Recent, beneath: Boolean, at: Int, done: (Boolean) -> Unit) = PhoneList.run {
    patience(service)
    val screen = service.resources.displayMetrics
    val name = packageOf(service, app)
    fun small() = windowsOf(service, name).any { it.width() in 1..(screen.widthPixels * 92 / 100) || it.height() in 1..(screen.heightPixels * 88 / 100) }
    val w = (screen.widthPixels * 0.62f).toInt()
    val place = Rect((screen.widthPixels - w) / 2, screen.heightPixels / 6, (screen.widthPixels + w) / 2, screen.heightPixels / 6 + (w * 1.6f).toInt())
    val ways = listOfNotNull<Pair<String, () -> Boolean>>(
      if (beneath) "the phone's own menu" to { PhoneList.menu(service, app.label, "Floating window", at) } else null,
      if (RecentList.OPPO) "mode $OPLUS" to { start(service, app, OPLUS, null) } else null,
      "mode $FREE" to { start(service, app, FREE, place) },
    )
    val way = ways.firstOrNull { (_, go) -> go() && until(1800, ::small) }
    Log.w(TAG, "recents: floating window ${way?.let { "by ${it.first}" } ?: "refused every way"}")
    main.post { done(way != null) }
  }

  /**
   * [first] above, [second] below. Every phone has its own way there, and the one that has worked comes first the next time.
   * [beneath]: the phone's own list is open. All of it goes on under a picture of [second].
   */
  fun pair(service: LockScreenService, first: Recent, second: Recent, beneath: Boolean, at: Int, at2: Int, done: (Boolean) -> Unit) = PhoneList.run {
    patience(service)
    val a = packageOf(service, first)
    val b = packageOf(service, second)
    val screen = service.resources.displayMetrics
    // Half of the screen each, above each other or side by side.
    fun half(it: Rect) = it.height() in 1..(screen.heightPixels * 8 / 10) || it.width() in 1..(screen.widthPixels * 8 / 10)
    // One app twice, with two accounts: two halves of it.
    fun both() = if (a == b) windowsOf(service, a).count(::half) > 1 else windowsOf(service, a).any(::half) && windowsOf(service, b).any(::half)
    fun other() = start(service, second, 0, null, Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT)
    // Android opens a second copy only as a whole: the other one then goes beside it.
    val swaps = Copies.isOne(second.name) && !Copies.isOne(first.name)
    fun full(it: Recent = first): Boolean {
      if (!start(service, it, 0, null)) return false
      until(2500) { windowsOf(service, packageOf(service, it)).isNotEmpty() }
      if (Copies.isOne(it.name)) SystemClock.sleep((500 * patience).toLong())
      SystemClock.sleep(260)
      return true
    }
    var open = beneath
    val ways = listOf<Pair<String, () -> Boolean>>(
      "beside" to {
        if (swaps) full(second) && start(service, first, 0, null, Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT) && until(2500, ::both)
        else !Copies.isOne(second.name) && full() && other() && until(2500, ::both)
      },
      // As by hand: its menu, and then the other app's card.
      "list" to {
        if (!open) service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_RECENTS)
        PhoneList.laid(service, (2500 * patience).toLong())
        SystemClock.sleep(200)
        PhoneList.menu(service, first.label, "Split", at) && run {
          SystemClock.sleep((700 * patience).toLong())
          PhoneList.press(service, second.label, at2) || other()
        } && until(3500, ::both)
      },
      // Android's own command, for the app in front; the other one goes into the half that is left.
      "command" to {
        full() && service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_TOGGLE_SPLIT_SCREEN) && run { SystemClock.sleep(500); other() } && until(2000, ::both)
      },
    )
    val kept = service.getSharedPreferences("launcherkit_recents", android.content.Context.MODE_PRIVATE)
    val best = RecentList.tune(service).optString("split").ifEmpty { kept.getString("splitWay", null) ?: "beside" }
    val way = ways.sortedBy { it.first != best }.firstOrNull { (_, go) -> runCatching(go).getOrDefault(false).also { open = false } }
    if (way != null) kept.edit().putString("splitWay", way.first).apply()
    Log.w(TAG, "recents: split screen ${way?.let { "by way of ${it.first}" } ?: "refused every way"}")
    main.post { done(way != null) }
  }
}
