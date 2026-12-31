package expo.modules.launcherkit

import android.content.SharedPreferences
import org.json.JSONObject

/**
 * The person's own choices for the status bar and the pill, made in Settings and kept there as one text
 * (src/settings/barLook.ts writes it). What is not chosen, or not known here, is as the owner approved it.
 */
internal data class BarLook(
  // ---- The status bar ----
  /** What it lies on: the "screen" that is in front, or always "black". */
  val ground: String = "screen",
  /** The battery's number: "off", "in" the battery or "out", beside it. */
  val percent: String = "off",
  /** All its words and signs, as a part of the approved size. */
  val size: Float = 1f,
  /** The battery alone, as a part of its approved size. */
  val battery: Float = 1f,
  /** How fast the internet goes. */
  val speed: Boolean = true,
  /** The Bluetooth device's battery, while one is connected. */
  val bluetooth: Boolean = true,
  /** The apps with a notification: their icons side by side in a "capsule" of glass or "stacked", only how many ("count"), or "off". */
  val apps: String = "capsule",
  /** The other SIM's signal, under the bars. */
  val second: Boolean = true,
  /** Whether something useful stands in the bar's free room by itself, and which of [RoomRules.KINDS] never do. */
  val room: Boolean = true,
  val leaves: Set<String> = emptySet(),
  /** How many dp lower than its approved place; higher where it is less than 0. */
  val down: Float = 0f,
  // ---- The pill ----
  /** There "always", only while something runs ("busy"), or "off". */
  val pill: String = "always",
  /** How wide it is with nothing in it, in dp. */
  val long: Float = 108f,
  /** Its light line: "off", "thin" or "strong". */
  val edge: String = "thin",
  /** What a tap opens: the "card" or the "app". */
  val tap: String = "card",
  /** The kinds ([Act.kind]) that are not to be in it. */
  val hides: Set<String> = emptySet(),
) {
  fun shows(kind: String) = pill != "off" && kind !in hides

  companion object {
    const val SETTING = "barLook"

    fun read(prefs: SharedPreferences): BarLook {
      val said = runCatching { JSONObject(prefs.getString("setting:$SETTING", null).orEmpty()) }.getOrNull() ?: return BarLook()
      /** The first one where it says nothing, or something else. */
      fun one(name: String, vararg of: String) = said.optString(name).takeIf { it in of } ?: of[0]
      fun all(name: String) = said.optJSONArray(name)?.let { list -> (0 until list.length()).map { list.optString(it) }.toSet() }.orEmpty()
      return BarLook(
        ground = one("ground", "screen", "black"),
        percent = one("percent", "off", "in", "out"),
        size = when (one("size", "normal", "small", "large")) { "small" -> 0.9f; "large" -> 1.1f; else -> 1f },
        battery = when (one("battery", "normal", "small", "large")) { "small" -> 0.82f; "large" -> 1.2f; else -> 1f },
        speed = said.optBoolean("speed", true),
        bluetooth = said.optBoolean("bluetooth", true),
        apps = one("apps", "capsule", "stacked", "count", "off"),
        second = said.optBoolean("second", true),
        room = said.optBoolean("room", true),
        leaves = all("leaves"),
        down = said.optDouble("down", 0.0).toFloat().takeIf { it.isFinite() }?.coerceIn(-6f, 8f) ?: 0f,
        pill = one("pill", "always", "busy", "off"),
        long = when (one("length", "normal", "short", "long")) { "short" -> 92f; "long" -> 126f; else -> 108f },
        edge = one("edge", "thin", "off", "strong"),
        tap = one("tap", "card", "app"),
        hides = all("hides"),
      )
    }
  }
}
