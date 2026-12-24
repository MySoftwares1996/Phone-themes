package com.mysoftwares.controlcenter.data

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

enum class Category { BANKING, PAYMENTS, OFFICE, PERSONAL, SHOPPING, TRAVEL, SOCIAL, OTHER }

/** What a notification is about, when its words make that clear. */
enum class Kind { NONE, OTP, DEBIT, CREDIT, PAYMENT, BILL, DELIVERY, MISSED_CALL }

/** One notification as kept in history. Codes and passwords are removed before it gets here. */
@Entity(tableName = "notifications", indices = [Index("key", "whenMs", "title", "text", unique = true)])
data class NotificationItem(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val key: String,
    val whenMs: Long,
    val postedAt: Long,
    val packageName: String,
    val appName: String,
    val title: String,
    val text: String,
    val category: Category,
    val kind: Kind = Kind.NONE,
    val sensitive: Boolean = false,
    val viewed: Boolean = false,
    val pinned: Boolean = false,
    val important: Boolean = false,
    val archived: Boolean = false,
)

/** Conditions left empty are not checked. Actions change only this app's own copy and alerts. */
@Entity(tableName = "rules")
data class Rule(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val enabled: Boolean = true,
    val packageName: String? = null,
    val appName: String? = null,
    val keyword: String = "",
    val category: Category? = null,
    val setCategory: Category? = null,
    val markImportant: Boolean = false,
    val pin: Boolean = false,
    val archive: Boolean = false,
    val alert: Boolean = false,
)

enum class Repeat { NONE, DAILY, WEEKLY, MONTHLY }

enum class Priority { LOW, NORMAL, HIGH }

enum class ReminderCategory { PERSONAL, OFFICE, BILLS, OTHER }

@Entity(tableName = "reminders")
data class Reminder(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val note: String = "",
    val priority: Priority = Priority.NORMAL,
    val category: ReminderCategory = ReminderCategory.PERSONAL,
    /** The first time asked for; a repeating reminder is counted from here. */
    val startAt: Long,
    val repeat: Repeat = Repeat.NONE,
    /** When to notify next. Null once a one-time reminder has rung. */
    val dueAt: Long? = startAt,
    val done: Boolean = false,
)
