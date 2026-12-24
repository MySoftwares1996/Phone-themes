package com.mysoftwares.controlcenter

import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import com.github.takahirom.roborazzi.captureRoboImage
import com.mysoftwares.controlcenter.core.Access
import com.mysoftwares.controlcenter.core.Battery
import com.mysoftwares.controlcenter.core.BatteryHealth
import com.mysoftwares.controlcenter.core.Connection
import com.mysoftwares.controlcenter.core.DeviceState
import com.mysoftwares.controlcenter.core.SettingsPage
import com.mysoftwares.controlcenter.core.Volume
import com.mysoftwares.controlcenter.core.VolumeKind
import com.mysoftwares.controlcenter.ui.Actions
import com.mysoftwares.controlcenter.ui.AppTheme
import com.mysoftwares.controlcenter.ui.Shell
import com.mysoftwares.controlcenter.ui.Tab
import com.mysoftwares.controlcenter.ui.ThemeChoice
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private class Recorder : Actions {
    val calls = mutableListOf<String>()
    override fun toggleTorch() { calls += "torch" }
    override fun toggleRotation() { calls += "rotation" }
    override fun cycleRinger() { calls += "ringer" }
    override fun toggleDnd() { calls += "dnd" }
    override fun setBrightness(position: Float) { calls += "brightness" }
    override fun setAutoBrightness(on: Boolean) { calls += "auto $on" }
    override fun setScreenTimeout(ms: Int) { calls += "timeout $ms" }
    override fun setVolume(kind: VolumeKind, level: Int) { calls += "volume" }
    override fun open(page: SettingsPage) { calls += "open $page" }
    override fun askFor(access: Access) { calls += "ask $access" }
}

/** Made-up readings, so the pictures show the screens full. */
private val sample = DeviceState(
    battery = Battery(72, charging = true, BatteryHealth.GOOD, 31.4f),
    connection = Connection.WIFI,
    internetWorks = true,
    wifiOn = true,
    bluetoothOn = false,
    mobileDataOn = true,
    locationOn = true,
    hasNfc = true,
    nfcOn = false,
    hasTorch = true,
    torchOn = true,
    brightness = 0.6f,
    screenTimeoutMs = 60_000,
    volumes = VolumeKind.entries.map { Volume(it, 6, 0, 15) },
    storageFreeBytes = 82_000_000_000,
    storageTotalBytes = 256_000_000_000,
)

/** The owner's screen size. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w359dp-h789dp-480dpi")
class ScreensTest {
    @get:Rule val compose = createComposeRule()
    private val actions = Recorder()

    private fun show(tab: Tab, dark: Boolean = false, state: DeviceState = sample) {
        compose.setContent { AppTheme(dark) { Shell(tab, {}, state, ThemeChoice.SYSTEM, {}, actions) } }
    }

    private fun picture(name: String) = compose.onRoot().captureRoboImage("build/screens/$name.png")

    @Test fun home() {
        show(Tab.HOME)
        compose.onNodeWithText("72%").assertIsDisplayed()
        picture("home")
        compose.onNodeWithText("Torch").performScrollTo().performClick()
        assertEquals(listOf("torch"), actions.calls)
    }

    @Test fun homeDark() {
        show(Tab.HOME, dark = true)
        picture("home-dark")
    }

    @Test fun controls() {
        show(Tab.CONTROLS)
        picture("controls")
        compose.onNodeWithText("Auto-rotate").performScrollTo().performClick()
        compose.onNodeWithText("2 min").performScrollTo().performClick()
        compose.onNodeWithText("Wi-Fi").performScrollTo().assertHasClickAction().performClick()
        assertEquals(listOf("rotation", "timeout 120000", "open WIFI"), actions.calls)
        compose.onNodeWithText("About phone").performScrollTo()
        picture("controls-end")
    }

    @Test fun settings() {
        show(Tab.SETTINGS)
        picture("settings")
    }

    @Test fun aPhoneWithoutTorchOrNfcShowsNeither() {
        show(Tab.CONTROLS, state = sample.copy(hasTorch = false, hasNfc = false))
        compose.onNodeWithText("Torch").assertDoesNotExist()
        compose.onNodeWithText("NFC").assertDoesNotExist()
    }
}
