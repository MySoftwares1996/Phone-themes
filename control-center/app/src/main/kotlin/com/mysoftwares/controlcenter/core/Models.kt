package com.mysoftwares.controlcenter.core

/** Everything the screens show, read in one go. `null` means the phone does not say, or lacks the part. */
data class DeviceState(
    val battery: Battery = Battery(),
    val connection: Connection = Connection.NONE,
    val internetWorks: Boolean = false,
    val wifiOn: Boolean? = null,
    val bluetoothOn: Boolean? = null,
    val mobileDataOn: Boolean? = null,
    val airplaneOn: Boolean = false,
    val locationOn: Boolean? = null,
    val nfcOn: Boolean? = null,
    val hasNfc: Boolean = false,
    val batterySaverOn: Boolean = false,
    val darkOn: Boolean = false,
    val hasTorch: Boolean = false,
    val torchOn: Boolean = false,
    val ringer: Ringer = Ringer.NORMAL,
    val dndOn: Boolean = false,
    val rotationOn: Boolean = false,
    /** Slider position, 0 to 1. */
    val brightness: Float = 0f,
    val autoBrightness: Boolean = false,
    val screenTimeoutMs: Int = 0,
    val volumes: List<Volume> = emptyList(),
    val storageFreeBytes: Long = 0,
    val storageTotalBytes: Long = 0,
    val canWriteSettings: Boolean = false,
    val canChangeDnd: Boolean = false,
)

data class Battery(
    val percent: Int? = null,
    val charging: Boolean = false,
    val health: BatteryHealth = BatteryHealth.UNKNOWN,
    val temperatureC: Float? = null,
)

enum class BatteryHealth { GOOD, OVERHEAT, COLD, DEAD, FAULT, UNKNOWN }

enum class Connection { NONE, WIFI, MOBILE, WIRED, OTHER }

enum class Ringer { NORMAL, VIBRATE, SILENT }

enum class VolumeKind { MEDIA, RING, NOTIFICATION, ALARM }

data class Volume(val kind: VolumeKind, val level: Int, val min: Int, val max: Int)

/** Access the user gives on a Settings screen. */
enum class Access { WRITE_SETTINGS, DND }

sealed interface Outcome {
    data object Done : Outcome
    data class Needs(val access: Access) : Outcome
    data object Failed : Outcome
    data object DndElsewhere : Outcome
}

/** Controls Android keeps to itself: the app can only open their Settings page. */
enum class SettingsPage {
    WIFI, BLUETOOTH, MOBILE_DATA, AIRPLANE, HOTSPOT, NFC, LOCATION, BATTERY_SAVER, DARK_MODE,
    DISPLAY, SOUND, ACCESSIBILITY, APPS, STORAGE, ABOUT, NETWORK,
}
