package expo.modules.launcherkit

import android.content.Context
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Today's steps, for the widget and the status bar. The step counter counts since the phone started, so the first reading of
 * each day is kept as the day's start (steps taken before anyone looked that day are not counted).
 */
internal object Steps {
  @Volatile private var total = -1f
  private var listener: SensorEventListener? = null

  /** -1 when the phone has no step counter, "Physical activity" is not allowed, or the first reading is still on its way. */
  @Synchronized
  fun today(context: Context): Int {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
      context.checkSelfPermission(android.Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED
    ) return -1
    val sensors = context.applicationContext.getSystemService(Context.SENSOR_SERVICE) as? SensorManager ?: return -1
    val counter = sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) ?: return -1
    if (listener == null) {
      val own = object : SensorEventListener {
        override fun onSensorChanged(event: SensorEvent) {
          total = event.values[0]
        }
        override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
      }
      listener = own
      sensors.registerListener(own, counter, SensorManager.SENSOR_DELAY_NORMAL)
    }
    val all = total
    if (all < 0) return -1
    val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    val saved = context.getSharedPreferences("launcher_kit", Context.MODE_PRIVATE)
    val sameDay = saved.getString("stepsDay", null) == today
    var base = saved.getFloat("stepsBase", -1f)
    if (!sameDay || base < 0f || all < base) {
      // A new day starts here; a count below the start means the phone restarted, so it counts from 0 again.
      base = if (sameDay) 0f else all
      saved.edit().putString("stepsDay", today).putFloat("stepsBase", base).apply()
    }
    return (all - base).toInt()
  }
}
