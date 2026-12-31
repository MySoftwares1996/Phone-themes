package com.phonethemes.keys

import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Something that was copied. [kept]: the person pinned it, and it stays. */
class Clip(val text: String, val at: Long, val kept: Boolean = false)

/** What stays of the copied words, the newest first. Nothing of Android in here. */
internal object ClipRule {
  const val DAY = 24 * 3600_000L
  const val MOST = 15
  const val LONG = 5000

  fun add(all: List<Clip>, text: String, now: Long): List<Clip> {
    if (text.isBlank() || text.length > LONG) return alive(all, now)
    val same = all.firstOrNull { it.text == text }
    return alive(listOf(Clip(text, now, same?.kept == true)) + all.filter { it.text != text }, now)
  }

  /** Pinned ones first in the list that is shown; the others go after a day. */
  fun alive(all: List<Clip>, now: Long): List<Clip> {
    val left = all.filter { it.kept || now - it.at in 0 until DAY }
    val free = left.filter { !it.kept }.take(MOST).toSet()
    return left.filter { it.kept || it in free }
  }

  fun shown(all: List<Clip>) = all.filter { it.kept } + all.filter { !it.kept }
  fun keep(all: List<Clip>, text: String, on: Boolean) = all.map { if (it.text == text) Clip(it.text, it.at, on) else it }
}

/**
 * The words that were copied lately, for the keyboard alone. They stay on this phone, in no backup, and what an app marks as
 * secret (a password) is never taken in.
 */
class Clips(private val context: Context, private val wanted: () -> Boolean, private val changed: () -> Unit) {
  private val board = context.getSystemService(ClipboardManager::class.java)
  private val file get() = File(context.noBackupFilesDir, FILE)
  private var all: List<Clip> = read()
  private val listener = ClipboardManager.OnPrimaryClipChangedListener { runCatching { look() }.onFailure { Log.w("PhoneThemes", "keyboard: copied: ${it.javaClass.simpleName}") } }

  init { board.addPrimaryClipChangedListener(listener) }
  fun close() = board.removePrimaryClipChangedListener(listener)

  /** Newest first. */
  fun newest(now: Long = System.currentTimeMillis()): Clip? = all.filter { now - it.at in 0 until ClipRule.DAY }.maxByOrNull { it.at }
  fun list(): List<Clip> = ClipRule.shown(ClipRule.alive(all, System.currentTimeMillis()))

  fun keep(clip: Clip, on: Boolean) = put(ClipRule.keep(all, clip.text, on))
  fun drop(clip: Clip) = put(all.filter { it.text != clip.text })

  private fun look() {
    if (!wanted()) return
    val clip = board.primaryClip ?: return
    val about = clip.description
    if (Build.VERSION.SDK_INT >= 24 && about?.extras?.let { it.getBoolean(SECRET) || it.getBoolean("com.google.android.apps.photos.SENSITIVE") } == true) return
    if (about != null && !about.hasMimeType(ClipDescription.MIMETYPE_TEXT_PLAIN) && !about.hasMimeType(ClipDescription.MIMETYPE_TEXT_HTML)) return
    val text = (if (clip.itemCount > 0) clip.getItemAt(0).text else null)?.toString()?.trim('\n', ' ') ?: return
    put(ClipRule.add(all, text, System.currentTimeMillis()))
  }

  private fun put(next: List<Clip>) {
    all = next
    val list = JSONArray()
    for (c in next) list.put(JSONObject().put("text", c.text).put("at", c.at).put("kept", c.kept))
    runCatching { file.writeText(list.toString()) }
    changed()
  }

  private fun read(): List<Clip> = runCatching {
    val list = JSONArray(file.readText())
    ClipRule.alive((0 until list.length()).map { list.getJSONObject(it) }.map { Clip(it.getString("text"), it.getLong("at"), it.optBoolean("kept")) }, System.currentTimeMillis())
  }.getOrDefault(emptyList())

  fun forget() { all = emptyList(); clear(context) }

  companion object {
    private const val FILE = "keyboard-copied.json"
    /** ClipDescription.EXTRA_IS_SENSITIVE, which older Androids do not know by name. */
    private const val SECRET = "android.content.extra.IS_SENSITIVE"
    fun clear(context: Context) { File(context.noBackupFilesDir, FILE).delete() }
  }
}
