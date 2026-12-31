package expo.modules.launcherkit

import android.app.Notification
import android.app.PendingIntent
import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

/**
 * The Control Center's own data: the notification history (off until the user turns it on), its rules and its
 * reminders. It lives in the folder Android never backs up, so none of it leaves the phone.
 */
class ControlCenterStore private constructor(context: Context) : SQLiteOpenHelper(
  context, File(context.noBackupFilesDir, "control-center.db").path, null, 1,
) {
  private val app = context.applicationContext

  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL(
      "CREATE TABLE history (id INTEGER PRIMARY KEY AUTOINCREMENT, nkey TEXT, whenMs INTEGER, postedAt INTEGER, " +
        "packageName TEXT, appName TEXT, title TEXT, body TEXT, category TEXT, kind TEXT, viewed INTEGER DEFAULT 0, " +
        "pinned INTEGER DEFAULT 0, important INTEGER DEFAULT 0, archived INTEGER DEFAULT 0, " +
        "UNIQUE (nkey, whenMs, title, body))",
    )
    db.execSQL("CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT)")
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {}

  // ---- Small settings, rules and reminders, kept as JSON ----

  @Synchronized
  fun read(key: String): String? =
    readableDatabase.rawQuery("SELECT v FROM kv WHERE k = ?", arrayOf(key)).use { if (it.moveToFirst()) it.getString(0) else null }

  @Synchronized
  fun write(key: String, value: String) {
    writableDatabase.insertWithOnConflict("kv", null, ContentValues().apply { put("k", key); put("v", value) }, SQLiteDatabase.CONFLICT_REPLACE)
  }

  private fun settings() = runCatching { JSONObject(read("settings") ?: "{}") }.getOrDefault(JSONObject())

  // ---- History ----

  /** Saves one notification, after removing codes and passwords. Nothing is saved while history is off. */
  private fun keep(sbn: StatusBarNotification) {
    val settings = settings()
    if (!settings.optBoolean("record", false)) return
    val n = sbn.notification
    if (sbn.packageName == app.packageName) return
    if (n.flags and (Notification.FLAG_ONGOING_EVENT or Notification.FLAG_GROUP_SUMMARY) != 0) return
    // A second copy of an app is an app of its own.
    val id = Copies.idOf(app, sbn.packageName, sbn.user)
    val excluded = settings.optJSONArray("excluded") ?: JSONArray()
    if ((0 until excluded.length()).any { excluded.optString(it) == id }) return
    val title = n.extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty().trim()
    val text = (n.extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: n.extras.getCharSequence(Notification.EXTRA_TEXT))
      ?.toString().orEmpty().trim()
    if (title.isEmpty() && text.isEmpty()) return
    val appName = runCatching {
      app.packageManager.getApplicationLabel(app.packageManager.getApplicationInfo(sbn.packageName, 0)).toString()
    }.getOrDefault(sbn.packageName)
    val c = ControlCenterClassifier.classify(sbn.packageName, title, text, n.category)

    var category = c.category
    var important = ControlCenterClassifier.isImportant(c.kind)
    var pinned = false
    var archived = false
    var alert = false
    val rules = runCatching { JSONArray(read("rules") ?: "[]") }.getOrDefault(JSONArray())
    // Rules look at the words as they arrived, and at the category the app worked out, not one an earlier rule set.
    val words = "$title\n$text"
    for (i in 0 until rules.length()) {
      val r = rules.optJSONObject(i) ?: continue
      val from = r.optString("packageName")
      val keyword = r.optString("keyword").trim()
      val only = r.optString("category")
      // A rule with no condition would catch everything by accident, so it catches nothing.
      if (!r.optBoolean("on", true) || (from.isEmpty() && keyword.isEmpty() && only.isEmpty())) continue
      if (from.isNotEmpty() && from != id) continue
      if (keyword.isNotEmpty() && !words.contains(keyword, ignoreCase = true)) continue
      if (only.isNotEmpty() && only != c.category) continue
      r.optString("setCategory").takeIf { it.isNotEmpty() }?.let { category = it }
      important = important || r.optBoolean("important")
      pinned = pinned || r.optBoolean("pin")
      archived = archived || r.optBoolean("archive")
      alert = alert || r.optBoolean("alert")
    }

    val values = ContentValues().apply {
      put("nkey", sbn.key); put("whenMs", n.`when`); put("postedAt", sbn.postTime)
      put("packageName", id); put("appName", appName); put("title", c.title); put("body", c.text)
      put("category", category); put("kind", c.kind)
      put("important", important); put("pinned", pinned); put("archived", archived)
    }
    val row = writableDatabase.insertWithOnConflict("history", null, values, SQLiteDatabase.CONFLICT_IGNORE)
    if (row == -1L) return // already there
    if (alert) ControlCenterReminders.alert(app, row.toInt(), appName, c.title)
  }

  /** Removes history older than the user keeps; pinned ones stay. */
  private fun cleanUp() {
    val days = settings().optInt("retentionDays", 30)
    if (days <= 0) return
    writableDatabase.delete("history", "postedAt < ? AND pinned = 0", arrayOf((System.currentTimeMillis() - days * 86_400_000L).toString()))
  }

  fun history(): List<Map<String, Any?>> {
    cleanUp()
    val out = ArrayList<Map<String, Any?>>()
    readableDatabase.rawQuery(
      "SELECT id, packageName, appName, title, body, category, kind, postedAt, viewed, pinned, important, archived " +
        "FROM history ORDER BY pinned DESC, postedAt DESC LIMIT 500", null,
    ).use {
      while (it.moveToNext()) {
        out.add(
          mapOf(
            "id" to it.getInt(0), "packageName" to it.getString(1), "appName" to it.getString(2), "title" to it.getString(3),
            "text" to it.getString(4), "category" to it.getString(5), "kind" to it.getString(6), "postedAt" to it.getLong(7).toDouble(),
            "viewed" to (it.getInt(8) == 1), "pinned" to (it.getInt(9) == 1), "important" to (it.getInt(10) == 1),
            "archived" to (it.getInt(11) == 1),
          ),
        )
      }
    }
    return out
  }

  /** "read", "readAll", "pin", "important", "archive" (each with its new value), "delete" or "clear". */
  fun change(action: String, id: Int, on: Boolean) {
    val db = writableDatabase
    val one = arrayOf(id.toString())
    fun set(column: String, value: Boolean) = db.update("history", ContentValues().apply { put(column, value) }, "id = ?", one)
    when (action) {
      "read" -> set("viewed", true)
      "readAll" -> db.update("history", ContentValues().apply { put("viewed", true) }, null, null)
      "pin" -> set("pinned", on)
      "important" -> set("important", on)
      "archive" -> set("archived", on)
      "delete" -> db.delete("history", "id = ?", one)
      "clear" -> db.delete("history", null, null)
    }
  }

  /** The key and app of one saved notification, to open it. */
  fun source(id: Int): Pair<String, String>? =
    readableDatabase.rawQuery("SELECT nkey, packageName FROM history WHERE id = ?", arrayOf(id.toString())).use {
      if (it.moveToFirst()) it.getString(0) to it.getString(1) else null
    }

  companion object {
    @Volatile private var instance: ControlCenterStore? = null
    private val worker = Executors.newSingleThreadExecutor()

    fun of(context: Context): ControlCenterStore =
      instance ?: synchronized(this) { instance ?: ControlCenterStore(context.applicationContext).also { instance = it } }

    /** The tap action of notifications seen since the app started; Android does not let these be saved. */
    private val taps = object : LinkedHashMap<String, PendingIntent>(16, 0.75f, true) {
      override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, PendingIntent>) = size > 100
    }

    fun tap(key: String): PendingIntent? = synchronized(taps) { taps[key] }

    /** From the notification listener: kept off its thread, one at a time, and never able to stop it. */
    fun posted(context: Context, sbn: StatusBarNotification) {
      sbn.notification.contentIntent?.let { synchronized(taps) { taps[sbn.key] = it } }
      val app = context.applicationContext
      worker.execute {
        runCatching { of(app).keep(sbn) }.onFailure { android.util.Log.w("PhoneThemes", "History not saved: ${it.javaClass.simpleName}") }
      }
    }
  }
}
