package com.mysoftwares.controlcenter.system

import android.annotation.SuppressLint
import android.app.NotificationManager
import android.bluetooth.BluetoothManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.content.res.Resources
import android.database.ContentObserver
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.location.LocationManager
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.nfc.NfcAdapter
import android.os.BatteryManager
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.StatFs
import android.provider.Settings
import android.telephony.TelephonyManager
import androidx.core.content.ContextCompat
import com.mysoftwares.controlcenter.core.Battery
import com.mysoftwares.controlcenter.core.BatteryHealth
import com.mysoftwares.controlcenter.core.Connection
import com.mysoftwares.controlcenter.core.DeviceState
import com.mysoftwares.controlcenter.core.Ringer
import com.mysoftwares.controlcenter.core.Volume
import com.mysoftwares.controlcenter.core.VolumeKind
import com.mysoftwares.controlcenter.core.sliderFromBrightness
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.conflate

/** Reads the phone's current state, and says when to read it again. */
class DeviceMonitor(private val context: Context) {
    private val camera = context.getSystemService(CameraManager::class.java)
    private val audio = context.getSystemService(AudioManager::class.java)
    private val notifications = context.getSystemService(NotificationManager::class.java)
    private val connectivity = context.getSystemService(ConnectivityManager::class.java)

    /** The back camera's flash, or null if there is none. */
    val torchCameraId: String? = runCatching {
        camera.cameraIdList.firstOrNull {
            camera.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
        }
    }.getOrNull()

    @Volatile private var torchOn = false

    /** Emits once at the start and again whenever something shown on screen may have changed. */
    fun changes(): Flow<Unit> = callbackFlow {
        val main = Handler(Looper.getMainLooper())
        fun changed() { trySend(Unit) }

        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) = changed()
        }
        val filter = IntentFilter().apply {
            listOf(
                Intent.ACTION_BATTERY_CHANGED,
                Intent.ACTION_AIRPLANE_MODE_CHANGED,
                Intent.ACTION_TIME_TICK,
                WifiManager.WIFI_STATE_CHANGED_ACTION,
                "android.bluetooth.adapter.action.STATE_CHANGED",
                NfcAdapter.ACTION_ADAPTER_STATE_CHANGED,
                LocationManager.MODE_CHANGED_ACTION,
                PowerManager.ACTION_POWER_SAVE_MODE_CHANGED,
                AudioManager.RINGER_MODE_CHANGED_ACTION,
                NotificationManager.ACTION_INTERRUPTION_FILTER_CHANGED,
                "android.media.VOLUME_CHANGED_ACTION",
            ).forEach(::addAction)
        }
        // Exported, because Bluetooth and NFC announce changes from their own processes. All these
        // are broadcasts only Android may send, and hearing one only reads the state again.
        ContextCompat.registerReceiver(context, receiver, filter, ContextCompat.RECEIVER_EXPORTED)

        val observer = object : ContentObserver(main) {
            override fun onChange(selfChange: Boolean) = changed()
        }
        context.contentResolver.registerContentObserver(Settings.System.CONTENT_URI, true, observer)

        val torch = object : CameraManager.TorchCallback() {
            override fun onTorchModeChanged(cameraId: String, enabled: Boolean) {
                if (cameraId == torchCameraId) {
                    torchOn = enabled
                    changed()
                }
            }
        }
        camera.registerTorchCallback(torch, main)

        val network = object : ConnectivityManager.NetworkCallback() {
            override fun onCapabilitiesChanged(n: Network, c: NetworkCapabilities) = changed()
            override fun onLost(n: Network) = changed()
        }
        connectivity.registerDefaultNetworkCallback(network)

        changed()
        awaitClose {
            context.unregisterReceiver(receiver)
            context.contentResolver.unregisterContentObserver(observer)
            camera.unregisterTorchCallback(torch)
            connectivity.unregisterNetworkCallback(network)
        }
    }.conflate()

    fun read(): DeviceState {
        val resolver = context.contentResolver
        val caps = connectivity.getNetworkCapabilities(connectivity.activeNetwork)
        val nfc = if (context.packageManager.hasSystemFeature(PackageManager.FEATURE_NFC)) {
            NfcAdapter.getDefaultAdapter(context)
        } else null
        val storage = runCatching { StatFs(Environment.getDataDirectory().path) }.getOrNull()
        val (brightnessMin, brightnessMax) = brightnessRange()
        val brightness = Settings.System.getInt(resolver, Settings.System.SCREEN_BRIGHTNESS, brightnessMin)

        return DeviceState(
            battery = battery(),
            connection = when {
                caps == null -> Connection.NONE
                caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> Connection.WIFI
                caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> Connection.MOBILE
                caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> Connection.WIRED
                else -> Connection.OTHER
            },
            internetWorks = caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true,
            wifiOn = runCatching { context.getSystemService(WifiManager::class.java).isWifiEnabled }.getOrNull(),
            bluetoothOn = bluetoothOn(),
            mobileDataOn = mobileDataOn(),
            airplaneOn = Settings.Global.getInt(resolver, Settings.Global.AIRPLANE_MODE_ON, 0) == 1,
            locationOn = runCatching {
                context.getSystemService(LocationManager::class.java).isLocationEnabled
            }.getOrNull(),
            nfcOn = nfc?.let { runCatching { it.isEnabled }.getOrNull() },
            hasNfc = nfc != null,
            batterySaverOn = context.getSystemService(PowerManager::class.java).isPowerSaveMode,
            darkOn = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK ==
                Configuration.UI_MODE_NIGHT_YES,
            hasTorch = torchCameraId != null,
            torchOn = torchOn,
            ringer = when (audio.ringerMode) {
                AudioManager.RINGER_MODE_SILENT -> Ringer.SILENT
                AudioManager.RINGER_MODE_VIBRATE -> Ringer.VIBRATE
                else -> Ringer.NORMAL
            },
            dndOn = notifications.currentInterruptionFilter.let {
                it != NotificationManager.INTERRUPTION_FILTER_ALL &&
                    it != NotificationManager.INTERRUPTION_FILTER_UNKNOWN
            },
            rotationOn = Settings.System.getInt(resolver, Settings.System.ACCELEROMETER_ROTATION, 0) == 1,
            brightness = sliderFromBrightness(brightness, brightnessMin, brightnessMax),
            autoBrightness = Settings.System.getInt(resolver, Settings.System.SCREEN_BRIGHTNESS_MODE, 0) ==
                Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC,
            screenTimeoutMs = Settings.System.getInt(resolver, Settings.System.SCREEN_OFF_TIMEOUT, 0),
            volumes = VolumeKind.entries.map {
                val stream = streamOf(it)
                Volume(it, audio.getStreamVolume(stream), audio.getStreamMinVolume(stream), audio.getStreamMaxVolume(stream))
            },
            storageFreeBytes = storage?.availableBytes ?: 0,
            storageTotalBytes = storage?.totalBytes ?: 0,
            canWriteSettings = Settings.System.canWrite(context),
            canChangeDnd = notifications.isNotificationPolicyAccessGranted,
        )
    }

    /**
     * Some phone makers use a far larger brightness scale than Android's 255. The system's own
     * limits are not public, so they are looked up by name, falling back to the standard ones.
     */
    @SuppressLint("DiscouragedApi")
    fun brightnessRange(): Pair<Int, Int> {
        fun system(name: String, fallback: Int): Int = runCatching {
            val r = Resources.getSystem()
            val id = r.getIdentifier(name, "integer", "android")
            if (id == 0) fallback else r.getInteger(id)
        }.getOrDefault(fallback)
        val min = system("config_screenBrightnessSettingMinimum", 1).coerceAtLeast(1)
        val current = Settings.System.getInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS, 0)
        val max = maxOf(system("config_screenBrightnessSettingMaximum", 255), current)
        return min to max.coerceAtLeast(min + 1)
    }

    private fun battery(): Battery {
        val i = ContextCompat.registerReceiver(
            context, null, IntentFilter(Intent.ACTION_BATTERY_CHANGED), ContextCompat.RECEIVER_NOT_EXPORTED,
        ) ?: return Battery()
        val level = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
        val scale = i.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
        val status = i.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
        val tenths = i.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE)
        return Battery(
            percent = if (level >= 0 && scale > 0) level * 100 / scale else null,
            charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL,
            health = when (i.getIntExtra(BatteryManager.EXTRA_HEALTH, 0)) {
                BatteryManager.BATTERY_HEALTH_GOOD -> BatteryHealth.GOOD
                BatteryManager.BATTERY_HEALTH_OVERHEAT -> BatteryHealth.OVERHEAT
                BatteryManager.BATTERY_HEALTH_COLD -> BatteryHealth.COLD
                BatteryManager.BATTERY_HEALTH_DEAD -> BatteryHealth.DEAD
                BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE,
                BatteryManager.BATTERY_HEALTH_UNSPECIFIED_FAILURE -> BatteryHealth.FAULT
                else -> BatteryHealth.UNKNOWN
            },
            temperatureC = if (tenths == Int.MIN_VALUE) null else tenths / 10f,
        )
    }

    @SuppressLint("MissingPermission")
    private fun bluetoothOn(): Boolean? = runCatching {
        context.getSystemService(BluetoothManager::class.java)?.adapter?.isEnabled
    }.getOrNull()

    @SuppressLint("MissingPermission")
    private fun mobileDataOn(): Boolean? = runCatching {
        val phone = context.getSystemService(TelephonyManager::class.java)
        if (phone.simState == TelephonyManager.SIM_STATE_READY) phone.isDataEnabled else null
    }.getOrNull()

    companion object {
        fun streamOf(kind: VolumeKind): Int = when (kind) {
            VolumeKind.MEDIA -> AudioManager.STREAM_MUSIC
            VolumeKind.RING -> AudioManager.STREAM_RING
            VolumeKind.NOTIFICATION -> AudioManager.STREAM_NOTIFICATION
            VolumeKind.ALARM -> AudioManager.STREAM_ALARM
        }
    }
}
