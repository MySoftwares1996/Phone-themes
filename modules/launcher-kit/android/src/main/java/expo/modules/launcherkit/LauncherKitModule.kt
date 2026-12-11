package expo.modules.launcherkit

import android.app.Activity
import android.app.WallpaperManager
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.drawable.AdaptiveIconDrawable
import android.graphics.drawable.Drawable
import android.net.Uri
import android.provider.MediaStore
import android.util.Base64
import java.io.ByteArrayOutputStream
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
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
private const val SETTINGS_PREFIX = "setting:"
private const val ICON_SIZE = 144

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

    /**
     * Renders an app's icon as a transparent PNG data URI, in one of three styles:
     * - "colorful": the app's own colors, cut to the theme's rounded-square shape
     *   so every icon matches. Old square icons are placed on a white tile.
     * - "tinted": one color (the theme's), using the app's monochrome layer
     *   (Android 13 themed icons) when it has one.
     * - "original": the icon exactly as the app ships it.
     * cornerRatio is the shape's corner radius as a fraction of the icon size.
     */
    AsyncFunction("getAppIconAsync") { packageName: String, style: String, tintColor: String, cornerRatio: Double ->
      val icon = try {
        context.packageManager.getApplicationIcon(packageName).mutate()
      } catch (e: PackageManager.NameNotFoundException) {
        return@AsyncFunction ""
      }
      val bitmap = Bitmap.createBitmap(ICON_SIZE, ICON_SIZE, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(bitmap)
      when (style) {
        "tinted" -> drawThemedIcon(canvas, icon, android.graphics.Color.parseColor(tintColor))
        "colorful" -> drawColorfulIcon(canvas, icon, cornerRatio.toFloat())
        else -> {
          icon.setBounds(0, 0, ICON_SIZE, ICON_SIZE)
          icon.draw(canvas)
        }
      }
      val out = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
      bitmap.recycle()
      "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }

    /**
     * Package names of the phone's default apps for the dock, or null where
     * there is none: phone, messages, browser, camera.
     */
    AsyncFunction("getDefaultAppsAsync") {
      mapOf(
        "phone" to resolvePackage(Intent(Intent.ACTION_DIAL)),
        "messages" to resolvePackage(Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:"))),
        "browser" to resolvePackage(Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com"))),
        "camera" to resolvePackage(Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA))
      )
    }

    /** Small persistent key-value store for launcher settings. */
    Function("getSetting") { key: String ->
      prefs().getString(SETTINGS_PREFIX + key, null)
    }

    Function("setSetting") { key: String, value: String ->
      prefs().edit().putString(SETTINGS_PREFIX + key, value).apply()
    }
  }

  private fun resolvePackage(intent: Intent): String? {
    @Suppress("DEPRECATION")
    val info = context.packageManager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)
    val pkg = info?.activityInfo?.packageName ?: return null
    // "android" is the system chooser: there is no single default app.
    return if (pkg == "android" || pkg == context.packageName) null else pkg
  }

  private fun drawColorfulIcon(canvas: Canvas, icon: Drawable, cornerRatio: Float) {
    val size = ICON_SIZE.toFloat()
    if (icon is AdaptiveIconDrawable) {
      // Layers are 108dp with the visible area in the middle 72dp.
      val inset = (ICON_SIZE * 0.25f).toInt()
      icon.background?.let {
        it.setBounds(-inset, -inset, ICON_SIZE + inset, ICON_SIZE + inset)
        it.draw(canvas)
      }
      icon.foreground?.let {
        it.setBounds(-inset, -inset, ICON_SIZE + inset, ICON_SIZE + inset)
        it.draw(canvas)
      }
    } else {
      // Legacy icon: shrink it onto a white tile so it gets the same shape.
      canvas.drawColor(android.graphics.Color.WHITE)
      val pad = (ICON_SIZE * 0.16f).toInt()
      icon.setBounds(pad, pad, ICON_SIZE - pad, ICON_SIZE - pad)
      icon.draw(canvas)
    }
    // Keep only what is inside the theme's rounded square (anti-aliased edge).
    val mask = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_IN)
    }
    val radius = size * cornerRatio.coerceIn(0f, 0.5f)
    canvas.drawRoundRect(0f, 0f, size, size, radius, radius, mask)
  }

  private fun drawThemedIcon(canvas: Canvas, icon: Drawable, tint: Int) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && icon is AdaptiveIconDrawable) {
      val mono = icon.monochrome?.mutate()
      if (mono != null) {
        // Adaptive layers are 108dp with the visible area in the middle 72dp.
        val inset = (ICON_SIZE * 0.25f).toInt()
        mono.setBounds(-inset, -inset, ICON_SIZE + inset, ICON_SIZE + inset)
        mono.setTint(tint)
        mono.draw(canvas)
        return
      }
    }
    // No monochrome layer: draw the whole icon in shades of the tint color.
    val r = android.graphics.Color.red(tint) / 255f
    val g = android.graphics.Color.green(tint) / 255f
    val b = android.graphics.Color.blue(tint) / 255f
    val gray = ColorMatrix().apply { setSaturation(0f) }
    val toTint = ColorMatrix(
      floatArrayOf(
        r, 0f, 0f, 0f, 0f,
        0f, g, 0f, 0f, 0f,
        0f, 0f, b, 0f, 0f,
        0f, 0f, 0f, 1f, 0f
      )
    )
    gray.postConcat(toTint)
    icon.setBounds(0, 0, ICON_SIZE, ICON_SIZE)
    icon.colorFilter = ColorMatrixColorFilter(gray)
    icon.draw(canvas)
    icon.colorFilter = null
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
