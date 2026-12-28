package com.mysoftwares.dialer.call

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.camera2.CameraManager
import android.os.Handler
import android.os.Looper
import android.telecom.TelecomManager
import com.mysoftwares.dialer.data.AppPrefs

/** Optional extras while a call is ringing: blink the camera LED, and silence the ringer when flipped face-down. */
object RingExtras {
    private val handler = Handler(Looper.getMainLooper())
    private var flashing = false
    private var torchOn = false
    private var camera: CameraManager? = null
    private var cameraId: String? = null
    private var sensors: SensorManager? = null
    private var flipListener: SensorEventListener? = null
    private var silenced = false

    private val blink = object : Runnable {
        override fun run() {
            if (!flashing) return
            torchOn = !torchOn
            setTorch(torchOn)
            handler.postDelayed(this, 500)
        }
    }

    fun update(ctx: Context, ringing: Boolean) {
        if (ringing && AppPrefs.flashOnRing(ctx)) startFlash(ctx) else stopFlash()
        if (ringing && AppPrefs.flipToSilence(ctx)) startFlip(ctx) else stopFlip()
    }

    private fun startFlash(ctx: Context) {
        if (flashing) return
        runCatching {
            val cm = ctx.getSystemService(CameraManager::class.java)
            val id = cm.cameraIdList.firstOrNull { cm.getCameraCharacteristics(it).get(android.hardware.camera2.CameraCharacteristics.FLASH_INFO_AVAILABLE) == true }
                ?: return
            camera = cm; cameraId = id
            flashing = true
            handler.post(blink)
        }
    }

    private fun stopFlash() {
        if (!flashing) return
        flashing = false
        handler.removeCallbacks(blink)
        setTorch(false)
        torchOn = false
    }

    private fun setTorch(on: Boolean) {
        runCatching { cameraId?.let { camera?.setTorchMode(it, on) } }
    }

    private fun startFlip(ctx: Context) {
        if (flipListener != null) return
        val sm = ctx.getSystemService(SensorManager::class.java) ?: return
        val accel = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return
        silenced = false
        // A phone already lying face down when the call comes was not turned over: it must ring.
        var turnedUp = false
        val l = object : SensorEventListener {
            override fun onSensorChanged(e: SensorEvent) {
                if (e.values[2] > -2.0f) turnedUp = true
                // z close to -g means the screen faces the table.
                if (turnedUp && !silenced && e.values[2] < -8.0f) {
                    silenced = true
                    runCatching { ctx.getSystemService(TelecomManager::class.java).silenceRinger() }
                }
            }
            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
        }
        sensors = sm
        flipListener = l
        sm.registerListener(l, accel, SensorManager.SENSOR_DELAY_NORMAL)
    }

    private fun stopFlip() {
        flipListener?.let { sensors?.unregisterListener(it) }
        flipListener = null
    }
}
