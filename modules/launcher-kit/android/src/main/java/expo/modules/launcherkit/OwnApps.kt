package expo.modules.launcherkit

import android.app.Activity
import android.content.ComponentName
import android.content.Context

/** The phone app and Messages: each an app of its own to the person, but part of this package. Known under these names, in JavaScript too. */
object OwnApps {
  const val MESSAGES = "launcherkit.messages"
  private val PAGES = mapOf(RecentsOverride.DIALER to RecentsOverride.DIALER_ACTIVITY, MESSAGES to "com.phonethemes.messages.MessagesActivity")
  private val NAMES = PAGES.entries.associate { (name, page) -> page.substringAfterLast('.') to name }

  fun isOne(name: String?) = name != null && name in PAGES
  fun page(context: Context, name: String): ComponentName? = PAGES[name]?.let { ComponentName(context.packageName, it) }
  /** "DialerActivity": under that its look at the top is kept. */
  fun screen(name: String): String? = PAGES[name]?.substringAfterLast('.')
  /** Whose screen this is; null for the home screen and the others of the launcher itself. */
  fun of(screen: Activity?): String? = screen?.let { NAMES[it.javaClass.simpleName] }
  fun ofClass(name: String?): String? = PAGES.entries.firstOrNull { it.value == name }?.key
  /** Whose notification it is, by its channel: each wears the icon of its own app, wherever it stands. */
  fun ofChannel(channel: String?): String? = when (channel) {
    "messages", "messages_quiet" -> MESSAGES
    "incoming_call", "ongoing_call", "recording", "missed_calls", "missed_digest", "reminders" -> RecentsOverride.DIALER
    else -> null
  }
  fun label(name: String): String = if (name == MESSAGES) "Messages" else "Phone"
}
