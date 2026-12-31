package expo.modules.launcherkit

import android.view.MotionEvent
import android.view.VelocityTracker
import android.view.View
import android.view.ViewGroup
import android.widget.ScrollView
import kotlin.math.abs

/**
 * The swipe up on the lock screen, seen by the window itself. The page listens for it too, but does not get all of it (the
 * owner, 31 Dec: "Some times I am unable to swipe up"): one from the very foot is taken away by Android as its own way home,
 * and a list of notifications with more than fits kept every swipe on it, also at its end. It only looks; every touch goes on.
 */
internal class LockSwipe(private val page: View, private val up: () -> Unit) {
  private val density = page.resources.displayMetrics.density
  private var fromX = 0f
  private var fromY = 0f
  private var lastX = 0f
  private var lastY = 0f
  private var alone = false
  private var speed: VelocityTracker? = null
  /** The list under the finger, and how far it was scrolled as the finger came down. */
  private var list: ScrollView? = null
  private var listAt = 0

  fun see(e: MotionEvent) {
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        fromX = e.rawX
        fromY = e.rawY
        alone = true
        speed?.recycle()
        speed = VelocityTracker.obtain()
        list = listUnder(page, e.rawX, e.rawY)
        listAt = list?.scrollY ?: 0
      }
      MotionEvent.ACTION_POINTER_DOWN -> alone = false
    }
    if (e.actionMasked != MotionEvent.ACTION_CANCEL) {
      lastX = e.rawX
      lastY = e.rawY
      speed?.addMovement(e)
    }
    when (e.actionMasked) {
      MotionEvent.ACTION_UP -> {
        speed?.computeCurrentVelocity(1)
        // What the list went along with was for the list.
        if (alone && goesUp(way() - ((list?.scrollY ?: 0) - listAt), -(speed?.yVelocity ?: 0f))) up()
        end()
      }
      // Android took it for itself, which it does with what begins at its own edge.
      MotionEvent.ACTION_CANCEL -> {
        if (alone && fromY > page.height - FOOT * density && way() > BEGUN * density && way() > abs(lastX - fromX)) up()
        end()
      }
    }
  }

  private fun way() = fromY - lastY

  private fun goesUp(way: Float, fast: Float) =
    way > abs(lastX - fromX) && (way > page.height * FAR || (way > SHORT * density && fast > FAST * density))

  private fun end() {
    speed?.recycle()
    speed = null
    list = null
    alone = false
  }

  /** One that has more than fits. */
  private fun listUnder(of: View, x: Float, y: Float): ScrollView? {
    if (of.visibility != View.VISIBLE || of !is ViewGroup) return null
    for (i in of.childCount - 1 downTo 0) listUnder(of.getChildAt(i), x, y)?.let { return it }
    if (of !is ScrollView || !(of.canScrollVertically(1) || of.canScrollVertically(-1))) return null
    val at = IntArray(2)
    of.getLocationOnScreen(at)
    return of.takeIf { x >= at[0] && x < at[0] + of.width && y >= at[1] && y < at[1] + of.height }
  }

  private companion object {
    /** As far as in LockScreen.tsx: a part of the screen's height; or shorter (dp) and quick (dp in a thousandth of a second). */
    const val FAR = 0.12f
    const val SHORT = 36f
    const val FAST = 0.4f
    /** Android's own edge at the foot, in dp, and how far it lets a finger go before it takes it. */
    const val FOOT = 56f
    const val BEGUN = 4f
  }
}
