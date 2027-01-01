package expo.modules.launcherkit

import android.app.WallpaperManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import androidx.core.content.ContextCompat
import java.util.concurrent.Executors

/**
 * The picture behind the home screen as the phone's own wallpaper too (Settings, Wallpaper). Android shows that one on the way
 * home for as long as the home screen has not drawn itself: with the same picture there, only the widgets and icons come in.
 *
 * Android takes the colours of its buttons and of many apps from the wallpaper, and starts their pages anew with them (not the
 * launcher's own: `assetsPaths` in the manifests). So it is changed a moment after the screen has gone off, once for each picture, and never while a call goes on (the screen is
 * dark at the ear then). The lock screen's own wallpaper is left as it is.
 *
 * Woken again within that moment, or slept through by the phone, the change would wait for the next lock, and the picture of
 * before would be seen on each way home until then (the owner's film, 1 Jan). So what is still due is made up for while the
 * home screen stands still in front, where no other app's page is to be seen.
 */
object HomeWallpaper {
  private const val TAG = "PhoneThemes"
  /** By then the lock screen has come up behind the dark screen. */
  private const val SETTLED_MS = 2500L
  private const val MOST_MS = 20_000L
  /** A phone that refuses is not asked for ever. */
  private const val MOST_REFUSALS = 3

  private val main = Handler(Looper.getMainLooper())
  private val worker by lazy { Executors.newSingleThreadExecutor() }
  private var watching = false
  @Volatile private var refusals = 0

  private fun prefs(context: Context) = context.getSharedPreferences("launcherkit_wallpaper", Context.MODE_PRIVATE)

  /**
   * [key]: names the picture; empty where the phone's wallpaper is to be left alone. [layers] and [dark] as in
   * [RecentsOverride.setPicture]. An air update gives the same picture another address, but not another key.
   */
  fun want(context: Context, key: String, layers: List<String>, dark: Double) {
    val app = context.applicationContext
    if (key != prefs(app).getString("key", null)) refusals = 0
    prefs(app).edit().apply {
      putString("key", key)
      putString("picture", (listOf(dark.toString()) + layers).joinToString("\n"))
      // Switched off: whatever hangs there next is the person's. Switched on again, the picture is hung anew.
      if (key.isEmpty()) remove("set")
    }.apply()
    main.post { watch(app); if (front) still(app) }
  }

  private val STILL = Any()
  private const val STILL_MS = 2200L
  private var front = false

  /** The launcher has come to the front, or has left it. On the main thread. */
  fun atHome(context: Context, now: Boolean) {
    front = now
    main.removeCallbacksAndMessages(STILL)
    if (now) still(context.applicationContext)
  }

  private fun still(context: Context) {
    main.removeCallbacksAndMessages(STILL)
    main.postAtTime({
      if (front && due(context) != null && mayHangLit(context)) worker.execute { hang(context) }
    }, STILL, SystemClock.uptimeMillis() + STILL_MS)
  }

  /** Lit, unlocked, no other app's call, and this launcher is the home screen. */
  private fun mayHangLit(context: Context) =
    context.getSystemService(PowerManager::class.java)?.isInteractive == true &&
      context.getSystemService(android.app.KeyguardManager::class.java)?.isKeyguardLocked != true && (!LockScreenActivity.inCall(context) || ownCall(context)) && isHome(context)

  /** A call in the theme's own Phone app: another wallpaper leaves its page as it is, and without one the picture before was seen on each way home from it. */
  private fun ownCall(context: Context) =
    runCatching { context.getSystemService(android.telecom.TelecomManager::class.java)?.defaultDialerPackage == context.packageName }.getOrDefault(false)

  private fun due(context: Context): String? =
    prefs(context).getString("key", null)?.takeIf { it.isNotEmpty() && it != prefs(context).getString("set", null) && refusals < MOST_REFUSALS }

  private fun wanted(context: Context) = !prefs(context).getString("key", null).isNullOrEmpty()

  private fun watch(context: Context) {
    // Watched though nothing is due: with "Every unlock" the next picture is told just after the screen has gone off.
    if (watching || !wanted(context)) return
    watching = runCatching {
      ContextCompat.registerReceiver(context, object : BroadcastReceiver() {
        override fun onReceive(from: Context?, intent: Intent?) = dark(context)
      }, IntentFilter(Intent.ACTION_SCREEN_OFF), ContextCompat.RECEIVER_NOT_EXPORTED)
    }.isSuccess
  }

  /** The mark of what is to be done with the screen off. */
  private val HANGS = Any()

  private fun dark(context: Context) {
    // What is to hang is asked after the wait, not now: the next turn's picture is told during it.
    if (!wanted(context)) return
    // The phone would fall asleep before that, and go on with it as it is woken.
    val awake = runCatching {
      context.getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "phonethemes:wallpaper").apply { setReferenceCounted(false); acquire(MOST_MS) }
    }.getOrNull()
    fun done() { runCatching { awake?.release() } }
    main.removeCallbacksAndMessages(HANGS)
    main.postAtTime({ if (mayHang(context)) worker.execute { hang(context); done() } else done() }, HANGS, SystemClock.uptimeMillis() + SETTLED_MS)
  }

  /** The screen is still off, no other app has a call, and this is the phone's home screen. */
  private fun mayHang(context: Context) =
    context.getSystemService(PowerManager::class.java)?.isInteractive == false && (!LockScreenActivity.inCall(context) || ownCall(context)) && isHome(context)

  private fun isHome(context: Context) = runCatching {
    context.packageManager.resolveActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName == context.packageName
  }.getOrDefault(false)

  private fun hang(context: Context) {
    val key = due(context) ?: return
    // Held sideways, the picture would be measured across: the next time, then.
    if (context.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE) return
    val set = runCatching {
      val phone = WallpaperManager.getInstance(context)
      check(phone.isWallpaperSupported && phone.isSetWallpaperAllowed) { "not allowed" }
      val picture = checkNotNull(RecentsOverride.drawn(context, prefs(context).getString("picture", "").orEmpty().lines(), 1)) { "no picture" }
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) phone.setBitmap(picture, null, false, WallpaperManager.FLAG_SYSTEM) else phone.setBitmap(picture)
      } finally {
        picture.recycle()
      }
    }
    set.onSuccess {
      prefs(context).edit().putString("set", key).apply()
      Log.w(TAG, "Wallpaper: the phone's own is ${key.substringBefore('|')} now")
    }.onFailure {
      refusals++
      Log.w(TAG, "Wallpaper: not set (${it.javaClass.simpleName}: ${it.message?.take(80)})")
    }
  }
}
