package com.mysoftwares.controlcenter.system

import android.app.NotificationManager
import android.content.Context
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.provider.Settings
import com.mysoftwares.controlcenter.core.Access
import com.mysoftwares.controlcenter.core.Outcome
import com.mysoftwares.controlcenter.core.Ringer
import com.mysoftwares.controlcenter.core.VolumeKind
import com.mysoftwares.controlcenter.core.brightnessFromSlider

/** The changes a normal app is allowed to make. Each one says truthfully whether it happened. */
class Controls(
    private val context: Context,
    private val monitor: DeviceMonitor,
    private val canWrite: () -> Boolean = { Settings.System.canWrite(context) },
) {
    private val camera = context.getSystemService(CameraManager::class.java)
    private val audio = context.getSystemService(AudioManager::class.java)
    private val notifications = context.getSystemService(NotificationManager::class.java)

    fun setTorch(on: Boolean): Outcome {
        val id = monitor.torchCameraId ?: return Outcome.Failed
        return attempt { camera.setTorchMode(id, on) }
    }

    fun setBrightness(position: Float): Outcome = writing {
        val (min, max) = monitor.brightnessRange()
        // A level set by hand only holds with automatic brightness off.
        put(Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL) &&
            put(Settings.System.SCREEN_BRIGHTNESS, brightnessFromSlider(position, min, max))
    }

    fun setAutoBrightness(on: Boolean): Outcome = writing {
        put(
            Settings.System.SCREEN_BRIGHTNESS_MODE,
            if (on) Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC else Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL,
        )
    }

    fun setRotation(on: Boolean): Outcome = writing { put(Settings.System.ACCELEROMETER_ROTATION, if (on) 1 else 0) }

    fun setScreenTimeout(ms: Int): Outcome = writing { put(Settings.System.SCREEN_OFF_TIMEOUT, ms) }

    fun setRinger(ringer: Ringer): Outcome {
        val mode = when (ringer) {
            Ringer.NORMAL -> AudioManager.RINGER_MODE_NORMAL
            Ringer.VIBRATE -> AudioManager.RINGER_MODE_VIBRATE
            Ringer.SILENT -> AudioManager.RINGER_MODE_SILENT
        }
        // Going to or from silent changes Do Not Disturb, which needs the user's permission.
        val touchesDnd = ringer == Ringer.SILENT || audio.ringerMode == AudioManager.RINGER_MODE_SILENT
        if (touchesDnd && !notifications.isNotificationPolicyAccessGranted) return Outcome.Needs(Access.DND)
        return attempt { audio.ringerMode = mode }
    }

    fun setDnd(on: Boolean): Outcome {
        if (!notifications.isNotificationPolicyAccessGranted) return Outcome.Needs(Access.DND)
        val outcome = attempt {
            notifications.setInterruptionFilter(
                if (on) NotificationManager.INTERRUPTION_FILTER_PRIORITY else NotificationManager.INTERRUPTION_FILTER_ALL,
            )
        }
        // On Android 15 and later an app can only switch off what it switched on itself.
        val stillOn = !on && notifications.currentInterruptionFilter.let {
            it == NotificationManager.INTERRUPTION_FILTER_PRIORITY ||
                it == NotificationManager.INTERRUPTION_FILTER_ALARMS ||
                it == NotificationManager.INTERRUPTION_FILTER_NONE
        }
        return if (outcome == Outcome.Done && stillOn) Outcome.DndElsewhere else outcome
    }

    fun setVolume(kind: VolumeKind, level: Int): Outcome {
        val outcome = attempt { audio.setStreamVolume(DeviceMonitor.streamOf(kind), level, 0) }
        // Turning the ring down to nothing is silent mode, which Android guards the same way.
        val guarded = kind == VolumeKind.RING || kind == VolumeKind.NOTIFICATION
        return if (outcome == Outcome.Failed && guarded && !notifications.isNotificationPolicyAccessGranted) {
            Outcome.Needs(Access.DND)
        } else outcome
    }

    private fun put(name: String, value: Int): Boolean = Settings.System.putInt(context.contentResolver, name, value)

    private fun writing(write: () -> Boolean): Outcome {
        if (!canWrite()) return Outcome.Needs(Access.WRITE_SETTINGS)
        return runCatching { if (write()) Outcome.Done else Outcome.Failed }.getOrDefault(Outcome.Failed)
    }

    private inline fun attempt(block: () -> Unit): Outcome =
        runCatching { block(); Outcome.Done }.getOrDefault(Outcome.Failed)
}
