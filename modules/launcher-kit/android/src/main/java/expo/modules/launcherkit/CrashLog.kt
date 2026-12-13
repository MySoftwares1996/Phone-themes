package expo.modules.launcherkit

import android.content.Context
import java.io.PrintWriter
import java.io.StringWriter

/**
 * Remembers the last crash of the launcher (what failed and where) on the phone, so Settings can show it and it
 * can be fixed. When a home screen app crashes, the phone falls back to its own launcher, so a crash shows up as
 * "it went back to the system launcher". Nothing is sent anywhere.
 */
object CrashLog {
  private const val PREFS = "launcher_kit"
  private const val KEY = "lastCrash"
  @Volatile private var installed = false

  fun install(context: Context) {
    if (installed) return
    installed = true
    val app = context.applicationContext
    val previous = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, error ->
      try {
        val trace = StringWriter().also { error.printStackTrace(PrintWriter(it)) }.toString()
        app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
          .putLong("$KEY:time", System.currentTimeMillis())
          .putString(KEY, "[${thread.name}] " + trace.take(6000))
          .commit()
      } catch (e: Throwable) {
      }
      previous?.uncaughtException(thread, error)
    }
  }

  fun read(context: Context): Map<String, Any?>? {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val text = prefs.getString(KEY, null) ?: return null
    return mapOf("time" to prefs.getLong("$KEY:time", 0L).toDouble(), "text" to text)
  }

  fun clear(context: Context) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(KEY).remove("$KEY:time").apply()
  }
}
