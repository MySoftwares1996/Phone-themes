package com.mysoftwares.controlcenter

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import com.github.takahirom.roborazzi.captureRoboImage
import com.mysoftwares.controlcenter.core.Access
import com.mysoftwares.controlcenter.core.Battery
import com.mysoftwares.controlcenter.core.BatteryHealth
import com.mysoftwares.controlcenter.core.Connection
import com.mysoftwares.controlcenter.core.DeviceState
import com.mysoftwares.controlcenter.core.SettingsPage
import com.mysoftwares.controlcenter.core.Volume
import com.mysoftwares.controlcenter.core.VolumeKind
import com.mysoftwares.controlcenter.data.Accent
import com.mysoftwares.controlcenter.data.Category
import com.mysoftwares.controlcenter.data.Kind
import com.mysoftwares.controlcenter.data.NotificationItem
import com.mysoftwares.controlcenter.data.Priority
import com.mysoftwares.controlcenter.data.Reminder
import com.mysoftwares.controlcenter.data.Repeat
import com.mysoftwares.controlcenter.data.Rule
import com.mysoftwares.controlcenter.data.Section
import com.mysoftwares.controlcenter.data.Settings
import com.mysoftwares.controlcenter.domain.Filter
import com.mysoftwares.controlcenter.ui.Actions
import com.mysoftwares.controlcenter.ui.AppTheme
import com.mysoftwares.controlcenter.ui.ControlsScreen
import com.mysoftwares.controlcenter.ui.HomeScreen
import com.mysoftwares.controlcenter.ui.LocalCompactTiles
import com.mysoftwares.controlcenter.ui.NotificationActions
import com.mysoftwares.controlcenter.ui.NotificationsScreen
import com.mysoftwares.controlcenter.ui.ReminderAccess
import com.mysoftwares.controlcenter.ui.ReminderActions
import com.mysoftwares.controlcenter.ui.RemindersScreen
import com.mysoftwares.controlcenter.ui.RulesScreen
import com.mysoftwares.controlcenter.ui.SettingsScreen
import com.mysoftwares.controlcenter.ui.Shell
import com.mysoftwares.controlcenter.ui.Tab
import org.junit.Assert.assertEquals
import org.junit.Rule as TestRule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private class Recorder : Actions, NotificationActions, ReminderActions {
    val calls = mutableListOf<String>()
    var savedRule: Rule? = null
    var savedReminder: Reminder? = null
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
    override fun filter(filter: Filter) { calls += "filter ${filter.view}" }
    override fun open(item: NotificationItem) { calls += "note ${item.id}" }
    override fun markAllRead() { calls += "read all" }
    override fun pin(item: NotificationItem) { calls += "pin ${item.id}" }
    override fun important(item: NotificationItem) { calls += "important ${item.id}" }
    override fun archive(item: NotificationItem) { calls += "archive ${item.id}" }
    override fun delete(item: NotificationItem) { calls += "delete ${item.id}" }
    override fun deleteAll() { calls += "delete all" }
    override fun save(rule: Rule) { savedRule = rule }
    override fun delete(rule: Rule) { calls += "delete rule" }
    override fun save(reminder: Reminder) { savedReminder = reminder }
    override fun complete(reminder: Reminder) { calls += "complete" }
    override fun snooze(reminder: Reminder) { calls += "snooze" }
    override fun delete(reminder: Reminder) { calls += "delete reminder" }
}

/** Made-up readings and messages, so the pictures show the screens full. */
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

private val now = System.currentTimeMillis()

private val notes = listOf(
    NotificationItem(1, "a", 1, now - 60_000, "app.bank", "Example Bank", "Money out", "Rs.450 debited from A/c ••0000",
        Category.BANKING, Kind.DEBIT, important = true),
    NotificationItem(2, "b", 1, now - 3_600_000, "app.chat", "Chat", "A friend", "Are we meeting today?", Category.PERSONAL),
    NotificationItem(3, "c", 1, now - 7_200_000, "app.shop", "Shop", "On the way", "Your order is out for delivery",
        Category.SHOPPING, Kind.DELIVERY, viewed = true, pinned = true),
)

private val reminderItems = listOf(
    Reminder(1, "Pay the power bill", "Before the 5th", Priority.HIGH, startAt = now + 3_600_000),
    Reminder(2, "Drink water", startAt = now + 7_200_000, repeat = Repeat.DAILY),
)

/** The owner's screen size. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w359dp-h789dp-480dpi", application = android.app.Application::class)
class ScreensTest {
    @get:TestRule val compose = createComposeRule()
    private val actions = Recorder()

    private fun show(tab: Tab, dark: Boolean = false, content: @Composable (Modifier) -> Unit) {
        compose.setContent { AppTheme(dark, if (dark) Accent.GREEN else Accent.BLUE) { Shell(tab, {}, content = content) } }
    }

    private fun picture(name: String) = compose.onRoot().captureRoboImage("build/screens/$name.png")

    private fun home(dark: Boolean, settings: Settings = Settings()) = show(Tab.HOME, dark) {
        HomeScreen(sample, actions, it, settings, notes, reminderItems)
    }

    private fun controls(state: DeviceState = sample) = show(Tab.CONTROLS) { ControlsScreen(state, actions, it) }

    private fun notifications(access: Boolean, items: List<NotificationItem> = notes) = show(Tab.NOTIFICATIONS) {
        NotificationsScreen(items, Filter(), access, true, actions, { actions.calls += "grant" }, {}, {}, it)
    }

    @Test fun home() {
        home(false)
        compose.onNodeWithText("72%").assertIsDisplayed()
        picture("home")
        compose.onNodeWithText("Torch").performScrollTo().performClick()
        compose.onNodeWithText("Pay the power bill").performScrollTo()
        picture("home-end")
        assertEquals(listOf("torch"), actions.calls)
    }

    @Test fun homeDarkWithSmallTiles() {
        show(Tab.HOME, dark = true) {
            CompositionLocalProvider(LocalCompactTiles provides true) {
                HomeScreen(sample, actions, it, Settings(accent = Accent.GREEN, compactTiles = true, hiddenSections = setOf(Section.STORAGE, Section.BATTERY)), notes, reminderItems)
            }
        }
        picture("home-dark")
    }

    @Test fun controlsSwitchAndOpen() {
        controls()
        picture("controls")
        compose.onNodeWithText("Auto-rotate").performScrollTo().performClick()
        compose.onNodeWithText("2 min").performScrollTo().performClick()
        compose.onNodeWithText("Wi-Fi").performScrollTo().assertHasClickAction().performClick()
        assertEquals(listOf("rotation", "timeout 120000", "open WIFI"), actions.calls)
        compose.onNodeWithText("About phone").performScrollTo()
        picture("controls-end")
    }

    @Test fun aPhoneWithoutTorchOrNfcShowsNeither() {
        controls(sample.copy(hasTorch = false, hasNfc = false))
        compose.onNodeWithText("Torch").assertDoesNotExist()
        compose.onNodeWithText("NFC").assertDoesNotExist()
    }

    @Test fun notificationsList() {
        notifications(true)
        picture("notifications")
        compose.onNodeWithText("A friend").performClick()
        compose.onNodeWithContentDescription("Mark all as read").performClick()
        compose.onNodeWithContentDescription("Delete history").performClick()
        assertEquals(listOf("note 2", "read all"), actions.calls)
        compose.onNodeWithText("Delete").performClick()
        assertEquals("delete all", actions.calls.last())
    }

    @Test fun notificationsBeforeAccess() {
        notifications(false, emptyList())
        picture("notifications-off")
        compose.onNodeWithText("Open settings").performClick()
        assertEquals(listOf("grant"), actions.calls)
    }

    @Test fun makingARule() {
        show(Tab.NOTIFICATIONS) { RulesScreen(emptyList(), listOf("app.bank" to "Example Bank"), actions, {}, {}, it) }
        compose.onNodeWithText("Add rule").performClick()
        compose.onNodeWithText("Word or phrase").performTextInput("salary")
        compose.onNodeWithText("Mark important").performScrollTo().performClick()
        picture("rule-editor")
        compose.onNodeWithText("Save").performScrollTo().performClick()
        assertEquals("salary", actions.savedRule?.keyword)
        assertEquals(true, actions.savedRule?.markImportant)
    }

    @Test fun makingAReminder() {
        show(Tab.REMINDERS) { RemindersScreen(reminderItems, ReminderAccess(), actions, {}, {}, {}, it) }
        picture("reminders")
        compose.onAllNodesWithText("Done")[0].performClick()
        compose.onNodeWithText("Add reminder").performClick()
        compose.onNodeWithText("Title").performTextInput("Call home")
        picture("reminder-editor")
        compose.onNodeWithText("Save").performScrollTo().performClick()
        assertEquals("Call home", actions.savedReminder?.title)
        assertEquals(actions.savedReminder?.startAt, actions.savedReminder?.dueAt)
        assertEquals(listOf("complete"), actions.calls)
    }

    @Test fun settings() {
        var saved = Settings()
        show(Tab.SETTINGS) {
            SettingsScreen(sample, saved, { change -> saved = change(saved) }, actions, listOf("app.chat" to "Chat"), false, {}, {}, it)
        }
        picture("settings")
        compose.onNodeWithText("Small tiles").performScrollTo()
        compose.onNodeWithContentDescription("Move Storage up").performScrollTo().performClick()
        assertEquals(listOf("BATTERY", "STORAGE", "CONNECTIONS"), saved.sections.take(3).map { it.name })
        compose.onNodeWithText("Keep for").performScrollTo()
        picture("settings-history")
    }
}
