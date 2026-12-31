package com.phonethemes.keys

import android.Manifest
import android.app.Activity
import android.app.KeyguardManager
import android.content.ContentProvider
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.database.ContentObserver
import android.database.Cursor
import android.database.MatrixCursor
import android.graphics.Bitmap
import android.net.Uri
import android.os.Binder
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.provider.Settings
import android.util.Log
import android.util.LruCache
import android.util.Size
import android.widget.Toast
import java.io.FileNotFoundException
import java.util.concurrent.Executors

/** A screenshot, or a recording of the screen ([film], [long] ms). [at]: when it was made, in ms. */
class Shot(val id: Long, val film: Boolean, val name: String, val type: String, val at: Long, val long: Long) {
  val key get() = if (film) "v$id" else "i$id"
  val place: Uri get() = ContentUris.withAppendedId(if (film) MediaStore.Video.Media.EXTERNAL_CONTENT_URI else MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id)
}

/** The newest screenshots and screen recordings of the phone, and nothing else of its pictures. */
class Album(private val context: Context, private val changed: () -> Unit) {
  private val main = Handler(Looper.getMainLooper())
  private val worker = Executors.newSingleThreadExecutor()
  private val pictures = object : LruCache<String, Bitmap>(12 * 1024) { override fun sizeOf(key: String, value: Bitmap) = value.byteCount / 1024 }
  private val asked = HashSet<String>()
  private val tells = Runnable { changed() }
  private val eye = object : ContentObserver(main) {
    // One new picture is told of several times.
    override fun onChange(self: Boolean) { main.removeCallbacks(tells); main.postDelayed(tells, 500) }
  }
  private var looks = false

  fun watch(on: Boolean) {
    if (on == looks) return
    if (on) looks = runCatching {
      for (all in listOf(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, MediaStore.Video.Media.EXTERNAL_CONTENT_URI)) context.contentResolver.registerContentObserver(all, true, eye)
    }.isSuccess
    else { looks = false; main.removeCallbacks(tells); runCatching { context.contentResolver.unregisterContentObserver(eye) } }
  }

  fun close() { watch(false); worker.shutdownNow() }

  /** The newest first; told on the main thread. */
  fun read(most: Int, then: (List<Shot>) -> Unit) {
    if (!allowed(context)) return then(emptyList())
    run {
      val all = (find(false, most) + find(true, most)).sortedByDescending { it.at }.take(most)
      main.post { then(all) }
    }
  }

  private fun run(what: () -> Unit) { runCatching { worker.execute { runCatching(what).onFailure { Log.w(TAG, "pictures: $it") } } } }

  private fun find(film: Boolean, most: Int): List<Shot> {
    if (Build.VERSION.SDK_INT < 29) return emptyList()
    val path = MediaStore.MediaColumns.RELATIVE_PATH
    val name = MediaStore.MediaColumns.DISPLAY_NAME
    // The makers' own folders and names: Pictures/Screenshots, DCIM/Screenshots, Movies/ScreenRecorder, DCIM/Screen recordings, "Record_2026-…".
    val which = if (film) listOf("$path LIKE '%screen%rec%'", "$path LIKE '%screenshot%'", "$name LIKE '%screen%rec%'", "$name LIKE 'record\\_%' ESCAPE '\\'")
    else listOf("$path LIKE '%screenshot%'", "$name LIKE '%screenshot%'", "$name LIKE '%screen_shot%'")
    val from = if (film) MediaStore.Video.Media.EXTERNAL_CONTENT_URI else MediaStore.Images.Media.EXTERNAL_CONTENT_URI
    val columns = arrayOf(MediaStore.MediaColumns._ID, name, MediaStore.MediaColumns.MIME_TYPE, MediaStore.MediaColumns.DATE_ADDED) + if (film) arrayOf(MediaStore.MediaColumns.DURATION) else emptyArray()
    val out = ArrayList<Shot>()
    val how = Bundle().apply {
      putString(android.content.ContentResolver.QUERY_ARG_SQL_SELECTION, which.joinToString(" OR "))
      putString(android.content.ContentResolver.QUERY_ARG_SQL_SORT_ORDER, "${MediaStore.MediaColumns.DATE_ADDED} DESC")
      putInt(android.content.ContentResolver.QUERY_ARG_LIMIT, most)
    }
    context.contentResolver.query(from, columns, how, null)?.use { c ->
      while (c.moveToNext() && out.size < most) out += Shot(
        c.getLong(0), film, c.getString(1) ?: "", c.getString(2) ?: if (film) "video/mp4" else "image/png", c.getLong(3) * 1000, if (film) c.getLong(4) else 0,
      )
    }
    return out
  }

  /** Its small picture, or null while that is being fetched: [then] tells when it is there. */
  fun small(shot: Shot, then: () -> Unit): Bitmap? {
    pictures.get(shot.key)?.let { return it }
    if (Build.VERSION.SDK_INT < 29 || !asked.add(shot.key)) return null
    run {
      val got = runCatching { context.contentResolver.loadThumbnail(shot.place, Size(256, 256), null) }.getOrNull()
      main.post {
        if (got != null) pictures.put(shot.key, got)
        asked.remove(shot.key)
        if (got != null) then()
      }
    }
    return null
  }

  companion object {
    private const val TAG = "PhoneThemes"
    /** All pictures and films, not only some that were picked: a new screenshot would never be among those. */
    fun allowed(context: Context) = Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.READ_MEDIA_IMAGES) == PackageManager.PERMISSION_GRANTED &&
      context.checkSelfPermission(Manifest.permission.READ_MEDIA_VIDEO) == PackageManager.PERMISSION_GRANTED
    /** On a locked phone nothing of them is shown. */
    fun locked(context: Context) = context.getSystemService(KeyguardManager::class.java).isKeyguardLocked
  }
}

/**
 * Hands one of them to the app that is written in, with a right to read just that one. It stays where it is: a long recording
 * would take its time to be copied.
 */
class Handing : ContentProvider() {
  override fun onCreate() = true

  private fun real(uri: Uri): Uri {
    val part = uri.pathSegments
    val id = part.getOrNull(1)?.toLongOrNull() ?: throw FileNotFoundException("$uri")
    return ContentUris.withAppendedId(if (part[0] == "video") MediaStore.Video.Media.EXTERNAL_CONTENT_URI else MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id)
  }

  /** As this app itself: the one that asks has no right to the phone's pictures, only to this one from here. */
  private fun <T> own(what: () -> T): T {
    val who = Binder.clearCallingIdentity()
    try { return what() } finally { Binder.restoreCallingIdentity(who) }
  }

  override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor? {
    if (mode != "r") throw FileNotFoundException("Only to be read")
    val at = real(uri)
    return own { requireNotNull(context).contentResolver.openFileDescriptor(at, "r") }
  }

  override fun getType(uri: Uri): String? = runCatching { val at = real(uri); own { requireNotNull(context).contentResolver.getType(at) } }.getOrNull()

  override fun query(uri: Uri, projection: Array<out String>?, selection: String?, args: Array<out String>?, order: String?): Cursor {
    val at = real(uri)
    val asked = (projection ?: arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)).filter { it == OpenableColumns.DISPLAY_NAME || it == OpenableColumns.SIZE || it == MediaStore.MediaColumns.MIME_TYPE }.toTypedArray()
    val out = MatrixCursor(asked, 1)
    if (asked.isEmpty()) return out
    own {
      requireNotNull(context).contentResolver.query(at, asked, null, null, null)?.use { c -> if (c.moveToFirst()) out.addRow(Array<Any?>(asked.size) { c.getString(it) }) }
    }
    return out
  }

  override fun insert(uri: Uri, values: ContentValues?): Uri? = null
  override fun delete(uri: Uri, selection: String?, args: Array<out String>?) = 0
  override fun update(uri: Uri, values: ContentValues?, selection: String?, args: Array<out String>?) = 0

  companion object {
    fun of(context: Context, shot: Shot): Uri = Uri.parse("content://${context.packageName}.keyspictures/${if (shot.film) "video" else "image"}/${shot.id}")
  }
}

/** Asks for the pictures and films. A keyboard can't do that by itself. */
class PicturesActivity : Activity() {
  private var began = 0L

  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    if (state != null) return
    if (Build.VERSION.SDK_INT < 33 || Album.allowed(this)) return finish()
    began = SystemClock.uptimeMillis()
    requestPermissions(arrayOf(Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO) + if (Build.VERSION.SDK_INT >= 34) arrayOf(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) else emptyArray(), 1)
  }

  override fun onRequestPermissionsResult(code: Int, asked: Array<out String>, given: IntArray) {
    if (!Album.allowed(this)) {
      // Refused for good earlier: Android answers without asking, and only its own page helps.
      if (began > 0 && SystemClock.uptimeMillis() - began < 400) {
        Toast.makeText(this, "Tap Permissions, “Photos and videos”, then “Always allow all”", Toast.LENGTH_LONG).show()
        runCatching { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))) }
      } else Toast.makeText(this, "To see new screenshots here, choose “Allow all”", Toast.LENGTH_LONG).show()
    }
    finish()
  }

  companion object {
    fun open(from: Context) = from.startActivity(Intent(from, PicturesActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION))
  }
}
