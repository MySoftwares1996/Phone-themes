package com.mysoftwares.controlcenter.data

import androidx.room.Dao
import androidx.room.Database
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.RoomDatabase
import androidx.room.Upsert
import kotlinx.coroutines.flow.Flow

@Dao
interface NotificationDao {
    @Query("SELECT * FROM notifications ORDER BY postedAt DESC LIMIT 2000")
    fun all(): Flow<List<NotificationItem>>

    /** Returns -1 when the same notification is already there. */
    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insert(item: NotificationItem): Long

    @Query("UPDATE notifications SET viewed = 1 WHERE id = :id")
    suspend fun markViewed(id: Long)

    @Query("UPDATE notifications SET viewed = 1")
    suspend fun markAllViewed()

    @Query("UPDATE notifications SET pinned = :on WHERE id = :id")
    suspend fun setPinned(id: Long, on: Boolean)

    @Query("UPDATE notifications SET important = :on WHERE id = :id")
    suspend fun setImportant(id: Long, on: Boolean)

    @Query("UPDATE notifications SET archived = :on WHERE id = :id")
    suspend fun setArchived(id: Long, on: Boolean)

    @Query("DELETE FROM notifications WHERE id = :id")
    suspend fun delete(id: Long)

    @Query("DELETE FROM notifications")
    suspend fun deleteAll()

    @Query("DELETE FROM notifications WHERE packageName = :packageName")
    suspend fun deleteFrom(packageName: String)

    /** Pinned ones are kept whatever their age. */
    @Query("DELETE FROM notifications WHERE postedAt < :before AND pinned = 0")
    suspend fun deleteOlder(before: Long)
}

@Dao
interface RuleDao {
    @Query("SELECT * FROM rules ORDER BY id")
    fun all(): Flow<List<Rule>>

    @Query("SELECT * FROM rules WHERE enabled = 1 ORDER BY id")
    suspend fun active(): List<Rule>

    @Upsert suspend fun save(rule: Rule)

    @Delete suspend fun delete(rule: Rule)
}

@Dao
interface ReminderDao {
    @Query("SELECT * FROM reminders ORDER BY done, COALESCE(dueAt, startAt)")
    fun all(): Flow<List<Reminder>>

    @Query("SELECT * FROM reminders WHERE done = 0 AND dueAt IS NOT NULL")
    suspend fun waiting(): List<Reminder>

    @Query("SELECT * FROM reminders WHERE id = :id")
    suspend fun byId(id: Long): Reminder?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun save(reminder: Reminder): Long

    @Query("DELETE FROM reminders WHERE id = :id")
    suspend fun delete(id: Long)
}

@Database(entities = [NotificationItem::class, Rule::class, Reminder::class], version = 1, exportSchema = true)
abstract class AppDatabase : RoomDatabase() {
    abstract fun notifications(): NotificationDao
    abstract fun rules(): RuleDao
    abstract fun reminders(): ReminderDao
}
