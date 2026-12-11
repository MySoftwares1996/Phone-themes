package expo.modules.launcherkit

import android.app.Activity
import android.app.WallpaperManager
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val REQUEST_HOME_ROLE = 4711
private const val PREFS = "launcher_kit"
private const val KEY_APPLIED_THEME = "applied_theme_id"

class LauncherKitModule : Module() {
  private var pendingRolePromise: Promise? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("LauncherKit")

    /** True when this app is the phone's default home screen. */
    Function("isDefaultLauncher") {
      isDefaultLauncher()
    }

    /**
     * Asks Android to make this app the default home screen.
     * Android 10+: shows the system "Set as default home app" dialog.
     * Older versions, or if the dialog can't be shown: opens the Home app settings.
     * Resolves with whether the app is now the default.
     */
    AsyncFunction("requestDefaultLauncherAsync") { promise: Promise ->
      if (isDefaultLauncher()) {
        promise.resolve(true)
        return@AsyncFunction
      }
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("ERR_NO_ACTIVITY", "No foreground activity", null)
        return@AsyncFunction
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val roleManager = activity.getSystemService(RoleManager::class.java)
        if (roleManager != null && roleManager.isRoleAvailable(RoleManager.ROLE_HOME)) {
          pendingRolePromise?.resolve(isDefaultLauncher())
          pendingRolePromise = promise
          val intent = roleManager.createRequestRoleIntent(RoleManager.ROLE_HOME)
          activity.runOnUiThread { activity.startActivityForResult(intent, REQUEST_HOME_ROLE) }
          return@AsyncFunction
        }
      }
      openHomeSettings(activity)
      promise.resolve(false)
    }

    /** Opens the system "Default home app" settings screen. */
    Function("openHomeSettings") {
      appContext.currentActivity?.let { openHomeSettings(it) }
    }

    OnActivityResult { activity, payload ->
      if (payload.requestCode != REQUEST_HOME_ROLE) return@OnActivityResult
      val promise = pendingRolePromise ?: return@OnActivityResult
      pendingRolePromise = null
      val isDefault = isDefaultLauncher()
      // The role dialog is suppressed after repeated denials; fall back to settings.
      if (!isDefault && payload.resultCode != Activity.RESULT_OK) {
        openHomeSettings(activity)
      }
      promise.resolve(isDefault)
    }

    /**
     * Sets the phone's home and lock screen wallpaper to a vertical gradient.
     * On Android 12+, the system derives its Material You colors (quick settings,
     * notification shade, keyboard, dynamic-color apps) from the wallpaper, so this
     * spreads the theme across the phone.
     */
    AsyncFunction("applySystemThemeAsync") { themeId: String, colors: List<String> ->
      val parsed = colors.map { android.graphics.Color.parseColor(it) }.toIntArray()
      require(parsed.size >= 2) { "Need at least two wallpaper colors" }

      val metrics = context.resources.displayMetrics
      val width = maxOf(metrics.widthPixels, 1)
      val height = maxOf(metrics.heightPixels, 1)
      val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
      val paint = Paint().apply {
        shader = LinearGradient(0f, 0f, 0f, height.toFloat(), parsed, null, Shader.TileMode.CLAMP)
      }
      Canvas(bitmap).drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint)

      val wallpaperManager = WallpaperManager.getInstance(context)
      wallpaperManager.setBitmap(
        bitmap, null, true,
        WallpaperManager.FLAG_SYSTEM or WallpaperManager.FLAG_LOCK
      )
      bitmap.recycle()

      prefs().edit().putString(KEY_APPLIED_THEME, themeId).apply()
      true
    }

    /** The id of the theme last applied with applySystemThemeAsync, or null. */
    Function("getAppliedThemeId") {
      prefs().getString(KEY_APPLIED_THEME, null)
    }

    /** All apps with a launcher icon, sorted by name (this app excluded). */
    AsyncFunction("getInstalledAppsAsync") {
      val pm = context.packageManager
      val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
      @Suppress("DEPRECATION")
      pm.queryIntentActivities(intent, 0)
        .filter { it.activityInfo.packageName != context.packageName }
        .map {
          mapOf(
            "packageName" to it.activityInfo.packageName,
            "label" to it.loadLabel(pm).toString()
          )
        }
        .distinctBy { it["packageName"] }
        .sortedBy { (it["label"] as String).lowercase() }
    }
  }

  private fun prefs() = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun isDefaultLauncher(): Boolean {
    val ctx = appContext.reactContext ?: return false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val roleManager = ctx.getSystemService(RoleManager::class.java)
      if (roleManager != null && roleManager.isRoleAvailable(RoleManager.ROLE_HOME)) {
        return roleManager.isRoleHeld(RoleManager.ROLE_HOME)
      }
    }
    val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    @Suppress("DEPRECATION")
    val info = ctx.packageManager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)
    return info?.activityInfo?.packageName == ctx.packageName
  }

  private fun openHomeSettings(activity: Activity) {
    val intent = Intent(Settings.ACTION_HOME_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      activity.startActivity(intent)
    } catch (e: Exception) {
      activity.startActivity(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }
}
