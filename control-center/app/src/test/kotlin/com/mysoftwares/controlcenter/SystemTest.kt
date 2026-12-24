package com.mysoftwares.controlcenter

import android.app.Application
import android.app.NotificationManager
import android.media.AudioManager
import android.provider.Settings
import androidx.test.core.app.ApplicationProvider
import com.mysoftwares.controlcenter.core.Access
import com.mysoftwares.controlcenter.core.Outcome
import com.mysoftwares.controlcenter.core.Ringer
import com.mysoftwares.controlcenter.core.SettingsPage
import com.mysoftwares.controlcenter.core.VolumeKind
import com.mysoftwares.controlcenter.system.Controls
import com.mysoftwares.controlcenter.system.DeviceMonitor
import com.mysoftwares.controlcenter.system.SystemScreens
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

/** Android stood in for on the computer: this checks our calls, not a real phone's answers. */
@RunWith(RobolectricTestRunner::class)
class SystemTest {
    private val app: Application = ApplicationProvider.getApplicationContext()
    private val monitor = DeviceMonitor(app)
    private var allowed = true
    private val controls = Controls(app, monitor) { allowed }
    private val notifications = app.getSystemService(NotificationManager::class.java)

    @Test fun readsAndWatchesWithoutFailing() = runBlocking {
        monitor.changes().first()
        val state = monitor.read()
        assertEquals(VolumeKind.entries.size, state.volumes.size)
    }

    @Test fun asksBeforeWritingSettings() {
        allowed = false
        val needs = Outcome.Needs(Access.WRITE_SETTINGS)
        assertEquals(needs, controls.setBrightness(1f))
        assertEquals(needs, controls.setAutoBrightness(true))
        assertEquals(needs, controls.setRotation(true))
        assertEquals(needs, controls.setScreenTimeout(30_000))
    }

    @Test fun writesSettingsOnceAllowed() {
        Settings.System.putInt(app.contentResolver, Settings.System.SCREEN_BRIGHTNESS_MODE, 1)
        assertEquals(Outcome.Done, controls.setBrightness(1f))
        assertEquals(Outcome.Done, controls.setRotation(true))
        assertEquals(Outcome.Done, controls.setScreenTimeout(120_000))
        val state = monitor.read()
        assertEquals(1f, state.brightness, 0.01f)
        assertEquals(false, state.autoBrightness)
        assertEquals(true, state.rotationOn)
        assertEquals(120_000, state.screenTimeoutMs)
    }

    @Test fun silentAndDoNotDisturbNeedAccess() {
        shadowOf(notifications).setNotificationPolicyAccessGranted(false)
        assertEquals(Outcome.Needs(Access.DND), controls.setDnd(true))
        assertEquals(Outcome.Needs(Access.DND), controls.setRinger(Ringer.SILENT))
        assertEquals(Outcome.Done, controls.setRinger(Ringer.VIBRATE))
        assertEquals(AudioManager.RINGER_MODE_VIBRATE, app.getSystemService(AudioManager::class.java).ringerMode)
    }

    @Test fun switchesDoNotDisturbOnceAllowed() {
        shadowOf(notifications).setNotificationPolicyAccessGranted(true)
        assertEquals(Outcome.Done, controls.setDnd(true))
        assertTrue(monitor.read().dndOn)
        assertEquals(Outcome.Done, controls.setDnd(false))
        assertEquals(false, monitor.read().dndOn)
    }

    @Test fun everySettingsPageFallsBackToSettings() {
        SettingsPage.entries.forEach {
            assertEquals(Settings.ACTION_SETTINGS, SystemScreens.candidates(it).last().action)
            assertTrue(SystemScreens.open(app, SystemScreens.candidates(it)))
        }
    }
}
