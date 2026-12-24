package com.mysoftwares.controlcenter.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.VolumeOff
import androidx.compose.material.icons.automirrored.outlined.VolumeUp
import androidx.compose.material.icons.outlined.Accessibility
import androidx.compose.material.icons.outlined.AirplanemodeActive
import androidx.compose.material.icons.outlined.Apps
import androidx.compose.material.icons.outlined.BatterySaver
import androidx.compose.material.icons.outlined.Bluetooth
import androidx.compose.material.icons.outlined.DarkMode
import androidx.compose.material.icons.outlined.DisplaySettings
import androidx.compose.material.icons.outlined.DoNotDisturbOn
import androidx.compose.material.icons.outlined.FlashlightOn
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.Nfc
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material.icons.outlined.ScreenRotation
import androidx.compose.material.icons.outlined.SdStorage
import androidx.compose.material.icons.outlined.SignalCellularAlt
import androidx.compose.material.icons.outlined.Vibration
import androidx.compose.material.icons.outlined.Wifi
import androidx.compose.material.icons.outlined.WifiTethering
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.mysoftwares.controlcenter.R
import com.mysoftwares.controlcenter.core.DeviceState
import com.mysoftwares.controlcenter.data.Quick
import com.mysoftwares.controlcenter.core.Ringer
import com.mysoftwares.controlcenter.core.SettingsPage

@Composable
private fun onOff(on: Boolean?): String = stringResource(
    when (on) {
        true -> R.string.on
        false -> R.string.off
        null -> R.string.open
    },
)

/** The controls the app can switch itself. */
@Composable
fun switchTiles(state: DeviceState, actions: Actions, hidden: Set<Quick> = emptySet()): List<Tile> = buildList {
    if (state.hasTorch && Quick.TORCH !in hidden) {
        add(Tile(stringResource(R.string.torch), onOff(state.torchOn), Icons.Outlined.FlashlightOn, state.torchOn, actions::toggleTorch))
    }
    val (ringerName, ringerIcon) = when (state.ringer) {
        Ringer.NORMAL -> R.string.ringer_normal to Icons.AutoMirrored.Outlined.VolumeUp
        Ringer.VIBRATE -> R.string.ringer_vibrate to Icons.Outlined.Vibration
        Ringer.SILENT -> R.string.ringer_silent to Icons.AutoMirrored.Outlined.VolumeOff
    }
    val ringer = Tile(stringResource(R.string.ringer), stringResource(ringerName), ringerIcon, null, actions::cycleRinger)
    val dnd = Tile(stringResource(R.string.dnd), onOff(state.dndOn), Icons.Outlined.DoNotDisturbOn, state.dndOn, actions::toggleDnd)
    val rotation = Tile(stringResource(R.string.rotation), onOff(state.rotationOn), Icons.Outlined.ScreenRotation, state.rotationOn, actions::toggleRotation)
    if (Quick.RINGER !in hidden) add(ringer)
    if (Quick.DND !in hidden) add(dnd)
    if (Quick.ROTATION !in hidden) add(rotation)
}

/**
 * The controls that only Settings can switch. They are never drawn as lit switches: the word under
 * each says what the phone reports, and a tap opens the page.
 */
@Composable
fun settingsTiles(state: DeviceState, actions: Actions): List<Tile> {
    @Composable
    fun tile(label: Int, page: SettingsPage, icon: androidx.compose.ui.graphics.vector.ImageVector, on: Boolean? = null) =
        Tile(stringResource(label), onOff(on), icon, null) { actions.open(page) }

    return listOfNotNull(
        tile(R.string.wifi, SettingsPage.WIFI, Icons.Outlined.Wifi, state.wifiOn),
        tile(R.string.bluetooth, SettingsPage.BLUETOOTH, Icons.Outlined.Bluetooth, state.bluetoothOn),
        tile(R.string.mobile_data, SettingsPage.MOBILE_DATA, Icons.Outlined.SignalCellularAlt, state.mobileDataOn),
        tile(R.string.airplane, SettingsPage.AIRPLANE, Icons.Outlined.AirplanemodeActive, state.airplaneOn),
        tile(R.string.hotspot, SettingsPage.HOTSPOT, Icons.Outlined.WifiTethering),
        tile(R.string.location, SettingsPage.LOCATION, Icons.Outlined.LocationOn, state.locationOn),
        if (state.hasNfc) tile(R.string.nfc, SettingsPage.NFC, Icons.Outlined.Nfc, state.nfcOn) else null,
        tile(R.string.battery_saver, SettingsPage.BATTERY_SAVER, Icons.Outlined.BatterySaver, state.batterySaverOn),
        tile(R.string.dark_mode, SettingsPage.DARK_MODE, Icons.Outlined.DarkMode, state.darkOn),
        tile(R.string.display, SettingsPage.DISPLAY, Icons.Outlined.DisplaySettings),
        tile(R.string.sound, SettingsPage.SOUND, Icons.AutoMirrored.Outlined.VolumeUp),
        tile(R.string.network, SettingsPage.NETWORK, Icons.Outlined.Public),
        tile(R.string.apps, SettingsPage.APPS, Icons.Outlined.Apps),
        tile(R.string.storage_settings, SettingsPage.STORAGE, Icons.Outlined.SdStorage),
        tile(R.string.accessibility, SettingsPage.ACCESSIBILITY, Icons.Outlined.Accessibility),
        tile(R.string.about_phone, SettingsPage.ABOUT, Icons.Outlined.Info),
    )
}
