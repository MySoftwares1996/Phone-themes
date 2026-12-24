package com.mysoftwares.controlcenter

import com.mysoftwares.controlcenter.data.Category
import com.mysoftwares.controlcenter.data.Kind
import com.mysoftwares.controlcenter.data.NotificationItem
import com.mysoftwares.controlcenter.data.Repeat
import com.mysoftwares.controlcenter.data.Rule
import com.mysoftwares.controlcenter.domain.Classifier
import com.mysoftwares.controlcenter.domain.Filter
import com.mysoftwares.controlcenter.domain.View
import com.mysoftwares.controlcenter.domain.applyRules
import com.mysoftwares.controlcenter.domain.canSave
import com.mysoftwares.controlcenter.domain.filter
import com.mysoftwares.controlcenter.domain.nextAfter
import com.mysoftwares.controlcenter.domain.stats
import java.time.LocalDateTime
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private val zone = ZoneId.of("Asia/Kolkata")
private fun at(text: String, z: ZoneId = zone) = LocalDateTime.parse(text).atZone(z).toInstant().toEpochMilli()

private fun sort(title: String, text: String, app: String = "com.google.android.apps.messaging", category: String? = "msg") =
    Classifier.classify(app, title, text, category)

private fun item(id: Long, posted: Long, title: String = "t$id") = NotificationItem(
    id = id, key = "k$id", whenMs = posted, postedAt = posted, packageName = "app.one", appName = "One",
    title = title, text = "", category = Category.OTHER,
)

class DomainTest {
    @Test fun bankMessagesInTheSmsAppAreBanking() {
        val debit = sort("VM-BANK", "Rs.1,250.00 debited from A/c 123456789012 at a shop")
        assertEquals(Kind.DEBIT, debit.kind)
        assertEquals(Category.BANKING, debit.category)
        assertTrue(debit.text.contains("Rs.1,250.00"))
        assertFalse(debit.text.contains("123456789012"))
        assertTrue(debit.text.contains("••9012"))
        assertEquals(Kind.CREDIT, sort("VM-BANK", "INR 500 credited to your account").kind)
        assertEquals(Kind.BILL, sort("Power", "Your electricity bill is due on 5 Jan").kind)
        assertEquals(Category.PAYMENTS, sort("Google Pay", "You paid ₹40", "com.google.android.apps.nbu.paisa.user", null).category)
    }

    @Test fun codesAndPasswordsAreNeverKept() {
        for (words in listOf("482913 is your OTP. Do not share.", "Your verification code is 123-456", "G-771204 is your verification code")) {
            val c = sort("Service", words)
            assertEquals(words, Kind.OTP, c.kind)
            assertTrue(c.sensitive)
            assertFalse(c.text, Regex("\\d{4}|\\d{3}-\\d{3}").containsMatchIn(c.text))
        }
        val inTitle = sort("OTP 9921", "for your login")
        assertFalse(inTitle.title.contains("9921"))
        val pass = sort("IT desk", "Your password is Sunshine@12")
        assertFalse(pass.text.contains("Sunshine"))
        val card = sort("Shop", "Card 4111 1111 1111 1234 was used")
        assertFalse(card.text.contains("4111"))
        assertFalse(sort("Shop", "Card 3782 822463 10005 was used").text.contains("822463"))
        assertEquals("Call +91 90000 00000", sort("A friend", "Call +91 90000 00000", "com.whatsapp").text)
    }

    @Test fun ordinaryMessagesAreLeftAlone() {
        val c = sort("A friend", "I received your parcel, meet at 1830", "com.whatsapp")
        assertEquals(Kind.NONE, c.kind)
        assertEquals(Category.PERSONAL, c.category)
        assertEquals("I received your parcel, meet at 1830", c.text)
        assertEquals(Kind.DELIVERY, sort("Store", "Your order is out for delivery", "com.flipkart.android", null).kind)
        assertEquals(Kind.MISSED_CALL, sort("Missed call", "from a friend", "com.google.android.dialer", "missed_call").kind)
    }

    @Test fun rulesNeedAConditionAndAllMustMatch() {
        val n = item(1, 0, "Salary credited")
        val none = Rule(name = "empty", archive = true)
        assertFalse(applyRules(listOf(none), n, "Salary credited").item.archived)
        val both = Rule(name = "pay", packageName = "app.one", keyword = "salary", pin = true, alert = true, setCategory = Category.BANKING)
        val ruled = applyRules(listOf(both), n, "Salary credited")
        assertTrue(ruled.item.pinned && ruled.alert)
        assertEquals(Category.BANKING, ruled.item.category)
        assertFalse(applyRules(listOf(both.copy(packageName = "app.two")), n, "Salary credited").alert)
        assertFalse(applyRules(listOf(both.copy(enabled = false)), n, "Salary credited").alert)
    }

    @Test fun filtersByViewDateAndWords() {
        val now = at("2027-03-10T12:00:00")
        val items = listOf(
            item(1, at("2027-03-10T09:00:00"), "Milk"),
            item(2, at("2027-03-09T23:00:00"), "Rent").copy(pinned = true, viewed = true),
            item(3, at("2027-02-01T10:00:00"), "Old").copy(archived = true),
        )
        fun ids(f: Filter) = filter(items, f, now, zone).map { it.id }
        assertEquals(listOf(2L, 1L), ids(Filter()))
        assertEquals(listOf(1L), ids(Filter(days = 1)))
        assertEquals(listOf(1L), ids(Filter(view = View.UNREAD)))
        assertEquals(listOf(3L), ids(Filter(view = View.ARCHIVED)))
        assertEquals(listOf(2L), ids(Filter(query = "ren")))
        assertEquals(1, stats(items, now, zone).today)
    }

    @Test fun repeatsKeepTheirDayAndTime() {
        val start = at("2027-01-31T09:00:00")
        assertEquals(at("2027-02-28T09:00:00"), nextAfter(start, Repeat.MONTHLY, start, zone))
        assertEquals(at("2027-03-31T09:00:00"), nextAfter(start, Repeat.MONTHLY, at("2027-02-28T09:00:00"), zone))
        assertEquals(at("2027-02-07T09:00:00"), nextAfter(start, Repeat.WEEKLY, at("2027-02-01T00:00:00"), zone))
        assertEquals(null, nextAfter(start, Repeat.NONE, start, zone))
        val london = ZoneId.of("Europe/London")
        // The clocks go forward on 28 March 2027; 9 o'clock stays 9 o'clock.
        assertEquals(
            at("2027-03-28T09:00:00", london),
            nextAfter(at("2027-03-27T09:00:00", london), Repeat.DAILY, at("2027-03-27T09:00:00", london), london),
        )
        assertFalse(canSave("x", 5, Repeat.NONE, 10))
        assertTrue(canSave("x", 5, Repeat.DAILY, 10))
        assertFalse(canSave(" ", 20, Repeat.NONE, 10))
    }
}
