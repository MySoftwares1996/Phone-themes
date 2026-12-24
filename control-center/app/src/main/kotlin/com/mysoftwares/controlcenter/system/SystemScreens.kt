package com.mysoftwares.controlcenter.system

import android.content.Context
import android.content.Intent
import android.provider.Settings
import androidx.core.net.toUri
import com.mysoftwares.controlcenter.core.Access
import com.mysoftwares.controlcenter.core.SettingsPage

/** Opens pages of Android's own Settings. Phone makers move these, so each has a fallback. */
object SystemScreens {
    fun candidates(page: SettingsPage): List<Intent> {
        val actions = when (page) {
            SettingsPage.WIFI -> listOf(Settings.Panel.ACTION_WIFI, Settings.ACTION_WIFI_SETTINGS)
            SettingsPage.BLUETOOTH -> listOf(Settings.ACTION_BLUETOOTH_SETTINGS)
            SettingsPage.MOBILE_DATA -> listOf(Settings.Panel.ACTION_INTERNET_CONNECTIVITY, Settings.ACTION_DATA_ROAMING_SETTINGS)
            SettingsPage.AIRPLANE -> listOf(Settings.ACTION_AIRPLANE_MODE_SETTINGS)
            // Not a published action; the public wireless page stands behind it.
            SettingsPage.HOTSPOT -> listOf("android.settings.TETHER_SETTINGS", Settings.ACTION_WIRELESS_SETTINGS)
            SettingsPage.NFC -> listOf(Settings.ACTION_NFC_SETTINGS)
            SettingsPage.LOCATION -> listOf(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
            SettingsPage.BATTERY_SAVER -> listOf(Settings.ACTION_BATTERY_SAVER_SETTINGS)
            SettingsPage.DARK_MODE -> listOf(Settings.ACTION_DISPLAY_SETTINGS)
            SettingsPage.DISPLAY -> listOf(Settings.ACTION_DISPLAY_SETTINGS)
            SettingsPage.SOUND -> listOf(Settings.ACTION_SOUND_SETTINGS)
            SettingsPage.ACCESSIBILITY -> listOf(Settings.ACTION_ACCESSIBILITY_SETTINGS)
            SettingsPage.APPS -> listOf(Settings.ACTION_APPLICATION_SETTINGS)
            SettingsPage.STORAGE -> listOf(Settings.ACTION_INTERNAL_STORAGE_SETTINGS)
            SettingsPage.ABOUT -> listOf(Settings.ACTION_DEVICE_INFO_SETTINGS)
            SettingsPage.NETWORK -> listOf(Settings.ACTION_WIRELESS_SETTINGS)
        }
        return actions.map { Intent(it) } + Intent(Settings.ACTION_SETTINGS)
    }

    fun grant(context: Context, access: Access): List<Intent> = when (access) {
        Access.WRITE_SETTINGS -> listOf(
            Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, "package:${context.packageName}".toUri()),
            Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS),
        )
        Access.DND -> listOf(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))
    }

    /** Starts the first of [intents] the phone accepts. False if it accepts none. */
    fun open(context: Context, intents: List<Intent>): Boolean = intents.any {
        runCatching { context.startActivity(Intent(it).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess
    }
}
