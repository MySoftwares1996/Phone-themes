package expo.modules.launcherkit

import android.accessibilityservice.AccessibilityService
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Toast

/**
 * Android lets no ordinary app switch Wi-Fi, mobile data, aeroplane mode and the like. When the person presses one of
 * these in the Control Center, this opens Android's quick settings, presses that one switch and closes them again.
 * It runs only for such a press. A switch it can't find, or one that asks something first, is left open for the person.
 */
object QuickTap {
  private const val TAG = "PhoneThemes"
  private val main = Handler(Looper.getMainLooper())

  /** What each control may be called in quick settings: how a tile's name starts. */
  private val NAMES = mapOf(
    "wifi" to listOf("wi-fi", "wifi", "wlan", "internet"),
    "mobileData" to listOf("mobile data", "cellular data", "mobile network", "sim1", "sim 1", "sim2", "sim 2"),
    "bluetooth" to listOf("bluetooth"),
    "airplane" to listOf("aeroplane", "airplane", "flight mode"),
    "hotspot" to listOf("hotspot", "mobile hotspot", "personal hotspot", "portable hotspot"),
    "location" to listOf("location"),
    "batterySaver" to listOf("battery saver", "power saving", "power saver"),
    "darkMode" to listOf("dark mode", "dark theme"),
    "nfc" to listOf("nfc"),
    "nightLight" to listOf("night light", "eye comfort", "eye protection"),
    // The phone's own recorder, in place of asking to share the screen with this app.
    "record" to listOf("screen record", "screen recorder"),
  )

  fun press(service: AccessibilityService, id: String): String {
    val names = NAMES[id] ?: return "unsupported"
    main.removeCallbacksAndMessages(null)
    TopSwipe.allowSystem()
    if (!service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_QUICK_SETTINGS)) return "failed"
    main.postDelayed({ look(service, names, 0) }, 350)
    return "ok"
  }

  private fun look(service: AccessibilityService, names: List<String>, tries: Int) {
    runCatching {
      TopSwipe.allowSystem()
      val tile = find(service, names)
      if (tile != null && tile.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
        main.postDelayed({ finish(service) }, 500)
      } else if (tries > 2 && !open(service)) {
        // Closed by the person: nothing more is pressed or said.
        return
      } else if (tries < 14) {
        // Not there yet, or on a further page of switches. Never a slider: scrolling one would change its value.
        if (tries % 4 == 3) {
          nodes(service).filter { it.isScrollable && it.rangeInfo == null }.toList()
            .forEach { it.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD) }
        }
        main.postDelayed({ look(service, names, tries + 1) }, 250)
      } else {
        // Written where the problem report picks it up, with what the switches here are called.
        val seen = nodes(service).filter { it.isClickable && it.isVisibleToUser }.mapNotNull { nameOf(it, 0)?.take(24) }
        Log.w(TAG, "Quick tap: no switch called ${names.first()} among: ${seen.take(30).joinToString(" | ")}")
        // Said, so that a panel left open does not look like a press that did nothing.
        Toast.makeText(service, "Switch not found here. Add it to the phone's quick settings.", Toast.LENGTH_SHORT).show()
        // Android's panel is not left standing in front of the theme's.
        finish(service)
      }
    }.onFailure { Log.w(TAG, "Quick tap failed: ${it.javaClass.simpleName}") }
  }

  /** Whether Android's panel still covers the screen. */
  private fun open(service: AccessibilityService): Boolean = service.windows.any { window ->
    val bounds = android.graphics.Rect().also { window.getBoundsInScreen(it) }
    window.root?.packageName?.contains("systemui") == true && bounds.height() > service.resources.displayMetrics.heightPixels / 2
  }

  /**
   * Closed again, whatever the switch is called by now (Wi-Fi takes the network's name once on). A question it
   * brought up is a window of its own and stays for the person.
   */
  private fun finish(service: AccessibilityService) {
    runCatching {
      if (!open(service)) return
      service.performGlobalAction(
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) AccessibilityService.GLOBAL_ACTION_DISMISS_NOTIFICATION_SHADE
        else AccessibilityService.GLOBAL_ACTION_BACK,
      )
      TopSwipe.stopAllowingSystem()
    }
  }

  /**
   * The thing to press for the tile with one of these names, in Android's own panel. A tile is known by its own name,
   * not by any line on it: in aeroplane mode the Internet tile says "Aeroplane mode" too.
   */
  private fun find(service: AccessibilityService, names: List<String>): AccessibilityNodeInfo? {
    val matches = nodes(service).filter { node ->
      val name = if (node.isVisibleToUser && node.isClickable && node.viewIdResourceName?.contains("privacy") != true) nameOf(node, 0) else null
      name != null && name.length < 60 && names.any { name.startsWith(it) }
    }.toList()
    // In aeroplane mode the Internet tile, which comes first, goes by the same name and only asks a question. The
    // real switch is one that says it is a switch, and failing that the later tile.
    val best = matches.lastOrNull { it.isCheckable && it.className?.contains("Switch") == true } ?: matches.lastOrNull()
    if (matches.size > 1) Log.i(TAG, "Quick tap: ${matches.size} called ${names.first()}: " + matches.joinToString { "${nameOf(it, 0)}/${it.className}/${it.isCheckable}" })
    return best
  }

  /** Its description, or else the first words on it. */
  private fun nameOf(node: AccessibilityNodeInfo, depth: Int): String? {
    val said = node.contentDescription?.toString()?.takeIf { it.isNotBlank() } ?: node.text?.toString()?.takeIf { it.isNotBlank() }
    if (said != null) return said.trim().lowercase()
    if (depth < 4) for (i in 0 until node.childCount) node.getChild(i)?.let { child -> nameOf(child, depth + 1)?.let { return it } }
    return null
  }

  private fun nodes(service: AccessibilityService): Sequence<AccessibilityNodeInfo> = sequence {
    val queue = ArrayDeque<AccessibilityNodeInfo>()
    service.windows.mapNotNull { it.root }.filter { it.packageName?.contains("systemui") == true }.forEach { queue.add(it) }
    var seen = 0
    while (queue.isNotEmpty() && seen++ < 1500) {
      val node = queue.removeFirst()
      yield(node)
      for (i in 0 until node.childCount) node.getChild(i)?.let { queue.add(it) }
    }
  }
}
