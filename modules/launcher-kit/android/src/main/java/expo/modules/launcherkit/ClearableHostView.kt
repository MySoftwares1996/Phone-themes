package expo.modules.launcherkit

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetProviderInfo
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.RemoteViews
import android.widget.TextView
import java.util.WeakHashMap

/**
 * Another app's widget with its card taken away ("Clear" widget style). Only what covers the whole widget goes: its
 * background, and a picture lying behind everything else. Buttons and rows keep their own colours. With
 * [lightWords] ("Text colour: Auto") dark words are made white; pictures and words already light are left alone.
 */
class ClearableHostView(context: Context) : AppWidgetHostView(context) {
  var clear = false
    set(value) {
      field = value
      stripSoon()
    }

  var lightWords = false
    set(value) {
      field = value
      stripSoon()
    }

  /** The other app's own colours, to give back when this is switched off. */
  private val theirs = WeakHashMap<TextView, ColorStateList>()

  private val strip = Runnable {
    if (clear) strip(this)
    if (clear && lightWords) lighten(this) else restore()
  }

  private fun lighten(view: View) {
    if (view is TextView) {
      val color = view.currentTextColor
      // Dark by how bright it looks, not by one colour channel: green and orange words stay as they are.
      if (Color.red(color) * 0.299f + Color.green(color) * 0.587f + Color.blue(color) * 0.114f < 110f) {
        theirs[view] = view.textColors
        view.setTextColor(Color.argb(Color.alpha(color), 255, 255, 255))
      }
    } else if (view is ViewGroup) {
      // Words on a button or row with a colour of its own stay readable as the other app made them.
      for (i in 0 until view.childCount) view.getChildAt(i).let { if (it.background == null) lighten(it) }
    }
  }

  private fun restore() {
    for ((view, colors) in theirs) view.setTextColor(colors)
    theirs.clear()
  }

  private fun stripSoon() {
    removeCallbacks(strip)
    post(strip)
  }

  /** The other app redraws its widget, background and all. */
  override fun updateAppWidget(remoteViews: RemoteViews?) {
    super.updateAppWidget(remoteViews)
    stripSoon()
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    super.onLayout(changed, left, top, right, bottom)
    stripSoon()
  }

  private fun covers(v: View) = v.width >= width * 0.85f && v.height >= height * 0.85f

  private fun strip(group: ViewGroup) {
    if (width <= 0 || height <= 0) return
    for (i in 0 until group.childCount) {
      val child = group.getChildAt(i)
      if (!covers(child)) continue
      child.background = null
      // A picture with something drawn over it is a background; a widget that is one picture keeps it.
      if (child is ImageView && i < group.childCount - 1) child.alpha = 0f
      if (child is ViewGroup) strip(child)
    }
  }
}

/** The host that makes its widgets [ClearableHostView]s. */
class ClearableHost(context: Context, hostId: Int) : AppWidgetHost(context, hostId) {
  override fun onCreateView(context: Context, appWidgetId: Int, appWidget: AppWidgetProviderInfo?): AppWidgetHostView =
    ClearableHostView(context)
}
