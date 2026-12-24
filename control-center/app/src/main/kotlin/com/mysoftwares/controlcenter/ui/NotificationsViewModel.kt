package com.mysoftwares.controlcenter.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.mysoftwares.controlcenter.data.NotificationDao
import com.mysoftwares.controlcenter.data.NotificationItem
import com.mysoftwares.controlcenter.data.Rule
import com.mysoftwares.controlcenter.data.RuleDao
import com.mysoftwares.controlcenter.domain.Filter
import com.mysoftwares.controlcenter.system.NotificationListener
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/** What the notification screens can ask for. */
interface NotificationActions {
    fun filter(filter: Filter)
    fun open(item: NotificationItem)
    fun markAllRead()
    fun pin(item: NotificationItem)
    fun important(item: NotificationItem)
    fun archive(item: NotificationItem)
    fun delete(item: NotificationItem)
    fun deleteAll()
    fun save(rule: Rule)
    fun delete(rule: Rule)
}

@HiltViewModel
class NotificationsViewModel @Inject constructor(
    app: Application,
    private val dao: NotificationDao,
    private val rules: RuleDao,
) : AndroidViewModel(app), NotificationActions {
    val items: StateFlow<List<NotificationItem>> = dao.all().catch { emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val allRules: StateFlow<List<Rule>> = rules.all().catch { emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    private val _filter = MutableStateFlow(Filter())
    val current = _filter.asStateFlow()

    private val _access = MutableStateFlow(NotificationListener.granted(app))
    val access = _access.asStateFlow()

    fun refresh() {
        val app = getApplication<Application>()
        _access.value = NotificationListener.granted(app)
    }

    override fun filter(filter: Filter) { _filter.value = filter }

    override fun open(item: NotificationItem) {
        viewModelScope.launch { dao.markViewed(item.id) }
        NotificationListener.open(getApplication(), item)
    }

    override fun markAllRead() { viewModelScope.launch { dao.markAllViewed() } }
    override fun pin(item: NotificationItem) { viewModelScope.launch { dao.setPinned(item.id, !item.pinned) } }
    override fun important(item: NotificationItem) { viewModelScope.launch { dao.setImportant(item.id, !item.important) } }
    override fun archive(item: NotificationItem) { viewModelScope.launch { dao.setArchived(item.id, !item.archived) } }
    override fun delete(item: NotificationItem) { viewModelScope.launch { dao.delete(item.id) } }
    override fun deleteAll() { viewModelScope.launch { dao.deleteAll() } }
    override fun save(rule: Rule) { viewModelScope.launch { rules.save(rule) } }
    override fun delete(rule: Rule) { viewModelScope.launch { rules.delete(rule) } }
}
