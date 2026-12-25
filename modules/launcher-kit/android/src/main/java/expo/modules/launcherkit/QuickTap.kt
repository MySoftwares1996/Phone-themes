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
    "mobileData" to listOf("mobile data", "cellular data", "mobile network"),
    "bluetooth" to listOf("bluetooth"),
    "airplane" to listOf("aeroplane", "airplane", "flight mode"),
    "hotspot" to listOf("hotspot", "mobile hotspot", "personal hotspot", "portable hotspot"),
    "location" to listOf("location"),
    "batterySaver" to listOf("battery saver", "power saving", "power saver"),
    "darkMode" to listOf("dark mode", "dark theme"),
    "nfc" to listOf("nfc"),
    "nightLight" to listOf("night light", "eye comfort", "eye protection"),
  )

  fun press(service: AccessibilityService, id: String): String {
    val names = NAMES[id] ?: return "unsupported"
    main.removeCallbacksAndMessages(null)
    TopSwipe.allowSystem()
    if (!service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_QUICK_SETTINGS)) return "failed"
    main.postDelayed({ look(service, names, 0) }, 600)
    return "ok"
  }

  private fun look(service: AccessibilityService, names: List<String>, tries: Int) {
    runCatching {
      TopSwipe.allowSystem()
      val tile = find(service, names)
      if (tile != null && tile.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
        main.postDelayed({ finish(service, names) }, 900)
      } else if (tries < 14) {
        // Not there yet, or on a further page of switches.
        if (tries % 4 == 3) nodes(service).firstOrNull { it.isScrollable }?.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)
        main.postDelayed({ look(service, names, tries + 1) }, 300)
      } else {
        Log.i(TAG, "Quick tap: no switch called ${names.first()}")
        // Said, so that a panel left open does not look like a press that did nothing.
        Toast.makeText(service, "Switch not found here. Add it to the phone's quick settings.", Toast.LENGTH_LONG).show()
      }
    }.onFailure { Log.w(TAG, "Quick tap failed: ${it.javaClass.simpleName}") }
  }

  /** Closed again, unless the press brought up a question or a list: that is left for the person. */
  private fun finish(service: AccessibilityService, names: List<String>) {
    runCatching {
      if (find(service, names) == null) return
      service.performGlobalAction(
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) AccessibilityService.GLOBAL_ACTION_DISMISS_NOTIFICATION_SHADE
        else AccessibilityService.GLOBAL_ACTION_BACK,
      )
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
