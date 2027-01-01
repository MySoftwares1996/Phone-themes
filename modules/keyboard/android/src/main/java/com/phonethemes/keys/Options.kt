package com.phonethemes.keys

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONObject

/** What the person chose on the keyboard's page in Settings, and what the keyboard remembers. */
class Options(context: Context) {
  val saved: SharedPreferences = context.getSharedPreferences(NAME, Context.MODE_PRIVATE)
  private fun on(key: String, else_: Boolean = true) = saved.getBoolean(key, else_)

  val languages: List<String> get() = (saved.getString("languages", null)?.split(',') ?: listOf("en", "te", "hi")).filter { it in Layouts.NAMES }.ifEmpty { listOf("en") }
  var language: String
    get() = saved.getString("language", null)?.takeIf { it in languages } ?: languages.first()
    set(value) = saved.edit().putString("language", value).apply()
  val offers get() = on("offers")
  val mends get() = on("mends")
  val capitals get() = on("capitals")
  val slides get() = on("slides")
  val dots get() = on("dots")
  val bubbles get() = on("bubbles")
  /** A comma and a full stop beside the space bar. */
  val marks get() = on("marks")
  /** The numbers on the top row's letters, for a finger that rests. */
  val digits get() = on("digits")
  /** A sign on each letter of the two rows under it. */
  val symbols get() = on("symbols")
  val learns get() = on("learns")
  /** New screenshots and recordings over the keys. */
  val shots get() = on("shots")
  /** What was copied lately, over the keys and in a list of its own. */
  val clips get() = on("clips")
  /** Short words and what they stand for: {"adr": "12 Station Road"}. The short ones in small letters. */
  val shorts: Map<String, String> get() {
    val now = saved.getString("shorts", null) ?: return emptyMap()
    if (now != shortsOf) {
      shortsOf = now
      shortsAre = runCatching { JSONObject(now).let { o -> o.keys().asSequence().filter { it.isNotBlank() && o.optString(it).isNotEmpty() }.associate { it.lowercase() to o.getString(it) } } }.getOrDefault(emptyMap())
    }
    return shortsAre
  }
  private var shortsOf: String? = null
  private var shortsAre: Map<String, String> = emptyMap()
  val sound get() = on("sound", false)
  /** "off", "soft" or "strong". */
  val feel get() = saved.getString("feel", null) ?: "soft"
  /** "phone", "light" or "dark". */
  val look get() = saved.getString("look", null) ?: "phone"
  /** "small", "normal" or "large". */
  val size get() = when (saved.getString("size", null)) { "small" -> 0.92f; "large" -> 1.1f; else -> 1f }
  var hand: Int
    get() = saved.getInt("hand", 0)
    set(value) = saved.edit().putInt("hand", value).apply()
  /** The room under the keys for the phone's own line, in pixels, as it was last. */
  var foot: Int
    get() = saved.getInt("foot", 0)
    set(value) = saved.edit().putInt("foot", value).apply()
  var emoji: List<String>
    get() = saved.getString("emoji", null)?.split(' ')?.filter(String::isNotEmpty) ?: "😂 🙏 ❤️ 👍 😊 🥰 😍 🎉 👏 😭 🔥 😎 💐 😅 🤔 🌹".split(' ')
    set(value) = saved.edit().putString("emoji", value.joinToString(" ")).apply()

  companion object {
    const val NAME = "keyboard"
    /** A code that came in a message, for the row over the keys: "482913 1767160000000". Written by the Messages app. */
    const val CODE = "code"
  }
}
