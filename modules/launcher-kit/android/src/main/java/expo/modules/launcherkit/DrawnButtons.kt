package expo.modules.launcherkit

import android.app.Notification
import android.content.Context
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.service.notification.StatusBarNotification
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.RemoteViews
import android.widget.TextView
import java.util.concurrent.ConcurrentHashMap

/**
 * Some apps draw their notification themselves, buttons and all, and tell Android of no button. Those are found in the drawing:
 * it is made here once, out of sight, and what can be pressed in it and has a short name is a button like any other.
 */
internal object DrawnButtons {
  /** Their numbers begin here, after those the notification tells of. */
  const val FROM = 1000
  private const val LONGEST = 28
  private const val MOST = 5

  private class Found(val posted: Long, val titles: List<String>)

  private val found = ConcurrentHashMap<String, Found>()
  private val main = Handler(Looper.getMainLooper())
  // Not where the screen is drawn: a picture in the drawing may take a while.
  private val quietly by lazy { Handler(HandlerThread("notification buttons").apply { start() }.looper) }

  /** What has been found so far. Where it has not been looked at yet, [then] is called once something was found. */
  fun of(context: Context, sbn: StatusBarNotification, then: () -> Unit): List<String> {
    val known = found[sbn.key]
    if (known?.posted == sbn.postTime) return known.titles
    if (drawings(sbn.notification).isEmpty()) return emptyList()
    // One that is posted anew each second keeps its buttons meanwhile.
    found[sbn.key] = Found(sbn.postTime, known?.titles ?: emptyList())
    quietly.post {
      val titles = inIt(context, sbn).map { it.first }
      found[sbn.key] = Found(sbn.postTime, titles)
      if (titles != (known?.titles ?: emptyList<String>())) main.post(then)
    }
    return known?.titles ?: emptyList()
  }

  fun gone(key: String) {
    found.remove(key)
  }

  /** Presses the one of that number, as a finger on the drawing would. */
  fun press(context: Context, sbn: StatusBarNotification, index: Int): Boolean {
    val title = found[sbn.key]?.titles?.getOrNull(index - FROM) ?: return false
    main.post {
      val view = inIt(context, sbn).firstOrNull { it.first == title }?.second
      if (view == null || !runCatching { view.performClick() }.getOrDefault(false)) Log.w("PhoneThemes", "Notification: its button did nothing")
    }
    return true
  }

  @Suppress("DEPRECATION")
  private fun drawings(n: Notification): List<RemoteViews> = listOfNotNull(n.bigContentView, n.contentView, n.headsUpContentView)

  /** The buttons of the first of its drawings that has any: the large one before the small one. */
  private fun inIt(context: Context, sbn: StatusBarNotification): List<Pair<String, View>> {
    for (drawing in drawings(sbn.notification)) {
      val there = runCatching {
        val all = mutableListOf<Pair<String, View>>()
        gather(drawing.apply(context.applicationContext, FrameLayout(context.applicationContext)), true, all)
        all.distinctBy { it.first.lowercase() }.take(MOST)
      }.onFailure { Log.w("PhoneThemes", "Notification: its drawing cannot be read (${it.javaClass.simpleName})") }.getOrDefault(emptyList())
      if (there.isNotEmpty()) return there
    }
    return emptyList()
  }

  private fun gather(view: View, whole: Boolean, into: MutableList<Pair<String, View>>) {
    if (view.visibility != View.VISIBLE) return
    val before = into.size
    if (view is ViewGroup) for (i in 0 until view.childCount) gather(view.getChildAt(i), false, into)
    // The whole drawing, or a part of it with buttons of its own, is no button: a tap on it opens the notification.
    if (whole || into.size > before || !view.hasOnClickListeners()) return
    val name = nameOf(view)?.replace(Regex("\\s+"), " ")?.trim() ?: return
    if (name.length in 1..LONGEST) into += name to view
  }

  /** The one text on it, or what it is called for those who cannot see it. */
  private fun nameOf(view: View): String? {
    val texts = mutableListOf<String>()
    fun read(v: View) {
      if (v.visibility != View.VISIBLE) return
      if (v is TextView && !v.text.isNullOrBlank()) texts += v.text.toString()
      if (v is ViewGroup) for (i in 0 until v.childCount) read(v.getChildAt(i))
    }
    read(view)
    return if (texts.size > 1) null else texts.firstOrNull() ?: view.contentDescription?.toString()
  }
}
