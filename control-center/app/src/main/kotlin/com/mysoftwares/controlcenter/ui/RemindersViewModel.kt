package com.mysoftwares.controlcenter.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.mysoftwares.controlcenter.data.Reminder
import com.mysoftwares.controlcenter.data.ReminderDao
import com.mysoftwares.controlcenter.system.Notify
import com.mysoftwares.controlcenter.system.Reminders
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

interface ReminderActions {
    fun save(reminder: Reminder)
    fun complete(reminder: Reminder)
    fun snooze(reminder: Reminder)
    fun delete(reminder: Reminder)
}

/** Whether reminders can be shown, and on time. */
data class ReminderAccess(val notify: Boolean = true, val exact: Boolean = true)

@HiltViewModel
class RemindersViewModel @Inject constructor(
    app: Application,
    dao: ReminderDao,
    private val reminders: Reminders,
) : AndroidViewModel(app), ReminderActions {
    val items: StateFlow<List<Reminder>> = dao.all().catch { emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    private val _access = MutableStateFlow(read())
    val access = _access.asStateFlow()

    private fun read() = ReminderAccess(Notify.allowed(getApplication()), reminders.exact())

    fun refresh() {
        _access.value = read()
        // Alarms can be lost if the phone stopped the app; setting them again is harmless.
        viewModelScope.launch { runCatching { reminders.restore() } }
    }

    override fun save(reminder: Reminder) { viewModelScope.launch { reminders.save(reminder) } }
    override fun complete(reminder: Reminder) { viewModelScope.launch { reminders.complete(reminder.id) } }
    override fun snooze(reminder: Reminder) { viewModelScope.launch { reminders.snooze(reminder.id) } }
    override fun delete(reminder: Reminder) { viewModelScope.launch { reminders.delete(reminder.id) } }
}
