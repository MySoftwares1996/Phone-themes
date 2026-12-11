package expo.modules.launcherkit

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.location.Geocoder
import android.location.LocationManager
import android.provider.CalendarContract
import java.util.Locale

/** Data for the home screen widgets: next calendar event and the phone's rough location. */
object HomeData {
  private fun granted(context: Context, permission: String) =
    context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

  fun nextEvent(context: Context): Map<String, Any?>? {
    if (!granted(context, Manifest.permission.READ_CALENDAR)) return null
    val now = System.currentTimeMillis()
    val builder = CalendarContract.Instances.CONTENT_URI.buildUpon()
    ContentUris.appendId(builder, now - 12 * 3600_000L)
    ContentUris.appendId(builder, now + 7 * 24 * 3600_000L)
    val projection = arrayOf(
      CalendarContract.Instances.TITLE,
      CalendarContract.Instances.BEGIN,
      CalendarContract.Instances.END,
      CalendarContract.Instances.ALL_DAY,
      CalendarContract.Instances.EVENT_LOCATION,
    )
    return try {
      context.contentResolver.query(
        builder.build(), projection,
        "${CalendarContract.Instances.VISIBLE} = 1 AND ${CalendarContract.Instances.END} > ?",
        arrayOf(now.toString()),
        "${CalendarContract.Instances.BEGIN} ASC"
      )?.use { c ->
        if (!c.moveToFirst()) return@use null
        mapOf(
          "title" to (c.getString(0) ?: ""),
          "begin" to c.getLong(1).toDouble(),
          "end" to c.getLong(2).toDouble(),
          "allDay" to (c.getInt(3) == 1),
          "location" to (c.getString(4) ?: ""),
        )
      }
    } catch (e: Exception) {
      null
    }
  }

  /** Last known location (no GPS fix is started) and its town name. */
  @Suppress("DEPRECATION", "MissingPermission")
  fun location(context: Context): Map<String, Any?>? {
    if (!granted(context, Manifest.permission.ACCESS_COARSE_LOCATION)) return null
    val lm = context.getSystemService(LocationManager::class.java) ?: return null
    val loc = lm.getProviders(true)
      .mapNotNull { p -> try { lm.getLastKnownLocation(p) } catch (e: Exception) { null } }
      .maxByOrNull { it.time } ?: return null
    val place = try {
      if (Geocoder.isPresent()) {
        Geocoder(context, Locale.getDefault()).getFromLocation(loc.latitude, loc.longitude, 1)
          ?.firstOrNull()?.let { it.locality ?: it.subAdminArea ?: it.adminArea }
      } else null
    } catch (e: Exception) {
      null
    }
    return mapOf("latitude" to loc.latitude, "longitude" to loc.longitude, "place" to place)
  }
}
