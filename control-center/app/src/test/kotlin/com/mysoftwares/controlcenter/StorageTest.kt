package com.mysoftwares.controlcenter

import android.app.AlarmManager
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.os.Process
import android.service.notification.StatusBarNotification
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.mysoftwares.controlcenter.data.AppDatabase
import com.mysoftwares.controlcenter.data.Incoming
import com.mysoftwares.controlcenter.data.NotificationRepository
import com.mysoftwares.controlcenter.data.Prefs
import com.mysoftwares.controlcenter.data.Reminder
import com.mysoftwares.controlcenter.data.Repeat
import com.mysoftwares.controlcenter.data.Rule
import com.mysoftwares.controlcenter.data.Section
import com.mysoftwares.controlcenter.data.Settings
import com.mysoftwares.controlcenter.system.Channels
import com.mysoftwares.controlcenter.system.NotificationListener
import com.mysoftwares.controlcenter.system.Reminders
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class)
class StorageTest {
    private val app: Application = ApplicationProvider.getApplicationContext()
    private val db = Room.inMemoryDatabaseBuilder(app, AppDatabase::class.java).allowMainThreadQueries().build()
    private val prefs = Prefs(app)
    private val repository = NotificationRepository(db.notifications(), db.rules(), prefs)
    private val reminders = Reminders(app, db.reminders())
    private val alarms = shadowOf(app.getSystemService(AlarmManager::class.java))
    private val posted = shadowOf(app.getSystemService(NotificationManager::class.java))

    @Before fun start() = runBlocking {
        shadowOf(app).grantPermissions(android.Manifest.permission.POST_NOTIFICATIONS)
        Channels.create(app)
        prefs.update { Settings() }
    }

    @After fun close() = db.close()

    private fun incoming(text: String, key: String = "k", whenMs: Long = 1) =
        Incoming(key, whenMs, whenMs, "app.bank", "Bank", "Alert", text, null)

    @Test fun keepsOnceAndAppliesRules() = runBlocking {
        db.rules().save(Rule(name = "rent", keyword = "rent", pin = true, alert = true))
        val first = repository.add(incoming("Rent is due date tomorrow"))
        assertNotNull(first)
        assertTrue(first!!.alert)
        assertTrue(first.item.pinned)
        assertNull("the same again is not a second entry", repository.add(incoming("Rent is due date tomorrow")))
        assertNotNull("new words are a new entry", repository.add(incoming("Paid", whenMs = 2)))
        assertEquals(2, db.notifications().all().first().size)
    }

    @Test fun respectsTheUsersPrivacyChoices() = runBlocking {
        prefs.update { it.copy(record = false) }
        assertNull(repository.add(incoming("a")))
        prefs.update { it.copy(record = true, excluded = setOf("app.bank")) }
        assertNull(repository.add(incoming("a")))
        assertTrue(db.notifications().all().first().isEmpty())
    }

    @Test fun removesOldHistoryButNotPinned() = runBlocking {
        val day = 86_400_000L
        repository.add(incoming("old", "1", day))
        repository.add(incoming("old pinned", "2", day))
        repository.add(incoming("new", "3", 100 * day))
        db.notifications().setPinned(db.notifications().all().first().first { it.text == "old pinned" }.id, true)
        repository.cleanUp(100 * day)
        assertEquals(setOf("old pinned", "new"), db.notifications().all().first().map { it.text }.toSet())
    }

    @Test fun choicesAreSavedAndReadBack() = runBlocking {
        val order = Section.entries.reversed()
        prefs.update { it.copy(sections = order, hiddenSections = setOf(Section.DEVICE), retentionDays = 0, compactTiles = true) }
        val saved = prefs.current()
        assertEquals(order, saved.sections)
        assertEquals(setOf(Section.DEVICE), saved.hiddenSections)
        assertEquals(0, saved.retentionDays)
        assertTrue(saved.compactTiles)
    }

    @Test fun aReminderSetsRingsAndRepeats() = runBlocking {
        val now = System.currentTimeMillis()
        reminders.save(Reminder(title = "Water", startAt = now + 60_000, repeat = Repeat.DAILY))
        val saved = db.reminders().all().first().single()
        assertEquals(now + 60_000, alarms.scheduledAlarms.single().triggerAtMs)
        reminders.ring(saved.id, now)
        assertEquals("not due yet", 0, posted.allNotifications.size)
        reminders.ring(saved.id, now + 61_000)
        reminders.ring(saved.id, now + 61_000)
        assertEquals(1, posted.allNotifications.size)
        assertTrue(db.reminders().byId(saved.id)!!.dueAt!! > now + 61_000)
        reminders.snooze(saved.id, now)
        assertEquals(now + 600_000, db.reminders().byId(saved.id)!!.dueAt)
        reminders.complete(saved.id)
        assertTrue(db.reminders().byId(saved.id)!!.done)
        assertTrue(alarms.scheduledAlarms.isEmpty())
    }

    @Test fun missedRemindersRingAfterARestart() = runBlocking {
        val now = System.currentTimeMillis()
        reminders.save(Reminder(title = "Call", startAt = now - 1_000))
        reminders.restore(now)
        val r = db.reminders().all().first().single()
        assertNull(r.dueAt)
        assertFalse(r.done)
        assertEquals(1, posted.allNotifications.size)
        reminders.restore(now)
        assertEquals("it rings only once", 1, posted.allNotifications.size)
        reminders.delete(r.id)
        assertTrue(db.reminders().all().first().isEmpty())
    }

    @Test fun skipsOngoingAndItsOwn() {
        fun sbn(pkg: String, flags: Int, title: String): StatusBarNotification {
            val n = Notification.Builder(app, "alerts").setContentTitle(title).build()
            n.flags = flags
            @Suppress("DEPRECATION")
            return StatusBarNotification(pkg, pkg, 1, null, 1, 1, 0, n, Process.myUserHandle(), 5)
        }
        assertNotNull(NotificationListener.incoming(app, sbn("other.app", 0, "Hello")))
        assertNull(NotificationListener.incoming(app, sbn("other.app", Notification.FLAG_ONGOING_EVENT, "Playing")))
        assertNull(NotificationListener.incoming(app, sbn("other.app", Notification.FLAG_GROUP_SUMMARY, "3 messages")))
        assertNull(NotificationListener.incoming(app, sbn(app.packageName, 0, "Mine")))
        assertNull(NotificationListener.incoming(app, sbn("other.app", 0, "")))
    }
}
