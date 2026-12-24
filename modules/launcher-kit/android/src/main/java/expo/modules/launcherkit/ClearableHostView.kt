package expo.modules.launcherkit

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetProviderInfo
import android.content.Context
import android.graphics.Color
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.RemoteViews
import android.widget.TextView

/**
 * Another app's widget with its card taken away ("Clear" widget style). Only what covers the whole widget goes: its
 * background, and a picture lying behind everything else. Buttons and rows keep their own colours. A widget drawn
 * for a light card (mostly dark words) keeps that card see-through instead, or it could not be read.
 */
class ClearableHostView(context: Context) : AppWidgetHostView(context) {
  var clear = false
    set(value) {
      field = value
      stripSoon()
    }

  private val strip = Runnable { if (clear) strip(this, darkWords(this) > 0) }

  private fun stripSoon() {
    if (!clear) return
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

  /** How many more of the widget's texts are dark than light. */
  private fun darkWords(group: ViewGroup): Int {
    var balance = 0
    for (i in 0 until group.childCount) {
      val child = group.getChildAt(i)
      if (child.visibility != View.VISIBLE) continue
      if (child is TextView && !child.text.isNullOrBlank()) {
        val c = child.currentTextColor
        balance += if (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114 < 115_000) 1 else -1
      }
      if (child is ViewGroup) balance += darkWords(child)
    }
    return balance
  }

  private fun strip(group: ViewGroup, seeThrough: Boolean) {
    if (width <= 0 || height <= 0) return
    for (i in 0 until group.childCount) {
      val child = group.getChildAt(i)
      if (!covers(child)) continue
      if (child.background != null) {
        if (seeThrough) child.background.mutate().alpha = 160 else child.background = null
      }
      // A picture with something drawn over it is a background; a widget that is one picture keeps it.
      if (child is ImageView && i < group.childCount - 1) child.alpha = if (seeThrough) 0.6f else 0f
      if (child is ViewGroup) strip(child, seeThrough)
    }
  }
}

/** The host that makes its widgets [ClearableHostView]s. */
class ClearableHost(context: Context, hostId: Int) : AppWidgetHost(context, hostId) {
  override fun onCreateView(context: Context, appWidgetId: Int, appWidget: AppWidgetProviderInfo?): AppWidgetHostView =
    ClearableHostView(context)
}
