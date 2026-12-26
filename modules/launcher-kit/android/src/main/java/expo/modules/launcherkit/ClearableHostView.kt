package expo.modules.launcherkit

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetProviderInfo
import android.content.Context
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.RemoteViews

/**
 * Another app's widget with its card taken away ("Clear" widget style). Only what covers the whole widget goes: its
 * background, and a picture lying behind everything else. Buttons and rows keep their own colours. Dark words are
 * turned light by the app (HostedWidget, "Text colour").
 */
class ClearableHostView(context: Context) : AppWidgetHostView(context) {
  var clear = false
    set(value) {
      field = value
      stripSoon()
    }

  private val strip = Runnable { if (clear) strip(this) }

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
