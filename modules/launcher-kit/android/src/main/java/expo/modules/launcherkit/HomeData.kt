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
    )
    // All-day events are stored as UTC days: today as the same kind of number, and where the local day ends.
    val local = java.util.Calendar.getInstance()
    val utc = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC"))
    utc.clear()
    utc.set(local.get(java.util.Calendar.YEAR), local.get(java.util.Calendar.MONTH), local.get(java.util.Calendar.DAY_OF_MONTH))
    val todayUtc = utc.timeInMillis
    local.set(java.util.Calendar.HOUR_OF_DAY, 0)
    local.set(java.util.Calendar.MINUTE, 0)
    local.set(java.util.Calendar.SECOND, 0)
    local.set(java.util.Calendar.MILLISECOND, 0)
    local.add(java.util.Calendar.DAY_OF_MONTH, 1)
    val tonight = local.timeInMillis
    val self = CalendarContract.Instances.SELF_ATTENDEE_STATUS
    return try {
      context.contentResolver.query(
        builder.build(), projection,
        // A meeting the owner turned down is left out.
        "${CalendarContract.Instances.VISIBLE} = 1 AND ${CalendarContract.Instances.END} > ?" +
          " AND ($self IS NULL OR $self != ${CalendarContract.Attendees.ATTENDEE_STATUS_DECLINED})",
        arrayOf(now.toString()),
        "${CalendarContract.Instances.BEGIN} ASC"
      )?.use { c ->
        // Today's next meeting comes first: a holiday or birthday that lasts all day must not take its place.
        // Without one, the earliest event that is left.
        var first: Map<String, Any?>? = null
        while (c.moveToNext()) {
          val begin = c.getLong(1)
          val end = c.getLong(2)
          val allDay = c.getInt(3) == 1
          // Yesterday's holiday still counts as running until UTC midnight, which is later east of London.
          if (allDay && end <= todayUtc) continue
          val event = mapOf<String, Any?>(
            "title" to (c.getString(0) ?: ""),
            "begin" to begin.toDouble(),
            "end" to end.toDouble(),
            "allDay" to allDay,
          )
          if (!allDay && begin < tonight && end - begin < 24 * 3600_000L) return@use event
          if (first == null) first = event
          if (begin >= tonight) break
        }
        first
      }
    } catch (e: Exception) {
      null
    }
  }

  /** The next event that begins within [ahead] ms after [now]: its id, begin and end. Not what lasts all day or was turned down. */
  fun soon(context: Context, now: Long, ahead: Long): LongArray? {
    if (!granted(context, Manifest.permission.READ_CALENDAR)) return null
    val builder = CalendarContract.Instances.CONTENT_URI.buildUpon()
    ContentUris.appendId(builder, now)
    ContentUris.appendId(builder, now + ahead)
    val self = CalendarContract.Instances.SELF_ATTENDEE_STATUS
    return context.contentResolver.query(
      builder.build(), arrayOf(CalendarContract.Instances.EVENT_ID, CalendarContract.Instances.BEGIN, CalendarContract.Instances.END),
      "${CalendarContract.Instances.VISIBLE} = 1 AND ${CalendarContract.Instances.ALL_DAY} = 0 AND ${CalendarContract.Instances.BEGIN} > ?" +
        " AND ($self IS NULL OR $self != ${CalendarContract.Attendees.ATTENDEE_STATUS_DECLINED})",
      arrayOf(now.toString()), "${CalendarContract.Instances.BEGIN} ASC",
    )?.use { c -> if (c.moveToFirst()) longArrayOf(c.getLong(0), c.getLong(1), c.getLong(2)) else null }
  }

  /** To about two kilometres. */
  private fun rough(degrees: Double) = Math.round(degrees * 50) / 50.0

  /** Last known location (no GPS fix is started) and its town name. */
  @Suppress("DEPRECATION", "MissingPermission")
  fun location(context: Context): Map<String, Any?>? {
    if (!granted(context, Manifest.permission.ACCESS_COARSE_LOCATION)) return null
    val lm = context.getSystemService(LocationManager::class.java) ?: return null
    val loc = lm.getProviders(true)
      .mapNotNull { p -> try { lm.getLastKnownLocation(p) } catch (e: Exception) { null } }
      .maxByOrNull { it.time } ?: return null
    // The exact location may be allowed for the Wi-Fi network's name. The weather is asked for with the rough one all the same.
    loc.latitude = rough(loc.latitude)
    loc.longitude = rough(loc.longitude)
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
