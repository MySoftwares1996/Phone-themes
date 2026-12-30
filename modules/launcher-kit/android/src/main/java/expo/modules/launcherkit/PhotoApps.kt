package expo.modules.launcherkit

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.net.Uri
import android.provider.MediaStore
import android.util.Log

/** The gallery apps on the phone, asked for one photo or for several (the owner, 30 Dec: not Android's file page). */
internal object PhotoApps {
  private const val TAG = "PhoneThemes"
  private const val GOOGLE = "com.google.android.apps.photos"

  /**
   * The ways to ask, the best first. "Give content" comes with the right to read what is given, and is the one made for
   * several; "pick" is all that some galleries know. Android lets an app be asked by name only in a way it says it knows.
   */
  private fun ways() = listOf(
    Intent(Intent.ACTION_GET_CONTENT).setType("image/*"),
    Intent(Intent.ACTION_PICK).setType("image/*"),
    Intent(Intent.ACTION_PICK, MediaStore.Images.Media.EXTERNAL_CONTENT_URI),
  )

  private fun known(context: Context, way: Intent): List<ResolveInfo> =
    runCatching { context.packageManager.queryIntentActivities(way, PackageManager.MATCH_DEFAULT_ONLY) }.getOrDefault(emptyList())
      .filter { it.activityInfo.exported && it.activityInfo.permission == null && it.activityInfo.packageName != context.packageName }

  /** Every gallery with its name. File managers and cloud drives give content too: they are not among them. */
  fun list(context: Context): List<Map<String, String>> {
    val (content, pick, media) = ways().map { way -> known(context, way).map { it.activityInfo.packageName } }
    val galleries = runCatching {
      context.packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_APP_GALLERY), 0)
    }.getOrDefault(emptyList()).map { it.activityInfo.packageName }
    return (galleries.filter { it in content } + pick + media).distinct()
      .map { app ->
        // The phone's own gallery is often called "Photos" too.
        val name = if (app == GOOGLE) "Google Photos" else runCatching {
          context.packageManager.run { getApplicationLabel(getApplicationInfo(app, 0)).toString() }
        }.getOrDefault(app)
        mapOf("packageName" to app, "label" to name)
      }
      // The phone's own first, as it says itself.
      .sortedWith(compareBy({ it["packageName"] !in galleries }, { it["packageName"] == GOOGLE }, { it["label"]!!.lowercase() }))
  }

  /** Opens the gallery [app], or Android's file page where it is "" or does not open. False when nothing did. */
  fun open(activity: Activity, app: String, many: Boolean, request: Int): Boolean {
    val asked = if (app.isEmpty()) emptyList() else ways().mapNotNull { way ->
      known(activity, way).firstOrNull { it.activityInfo.packageName == app }?.let { way.setComponent(ComponentName(app, it.activityInfo.name)) }
    }
    val files = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
    return (asked + files).any { way ->
      if (many) way.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
      runCatching { activity.startActivityForResult(way, request) }
        .onFailure { Log.w(TAG, "Photos: ${way.action} not opened (${it.javaClass.simpleName})") }.isSuccess
    }
  }

  /** What was chosen, in the order it was. */
  fun chosen(data: Intent?): List<Uri> {
    val several = data?.clipData?.let { clip -> (0 until clip.itemCount).mapNotNull { clip.getItemAt(it).uri } }.orEmpty()
    return several.ifEmpty { listOfNotNull(data?.data) }.distinct()
  }
}
