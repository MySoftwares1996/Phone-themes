package com.mysoftwares.controlcenter.data

import android.content.Context
import androidx.datastore.preferences.core.MutablePreferences
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

enum class ThemeChoice { SYSTEM, LIGHT, DARK }

enum class Accent { BLUE, GREEN, PURPLE, ORANGE }

enum class Section { BATTERY, CONNECTIONS, STORAGE, QUICK, NOTIFICATIONS, REMINDERS, DEVICE }

enum class Quick { TORCH, RINGER, DND, ROTATION }

/** Days of history to keep; 0 keeps everything. */
val RETENTION_CHOICES = listOf(7, 30, 90, 0)

data class Settings(
    val theme: ThemeChoice = ThemeChoice.SYSTEM,
    val accent: Accent = Accent.BLUE,
    val compactTiles: Boolean = false,
    val sections: List<Section> = Section.entries,
    val hiddenSections: Set<Section> = emptySet(),
    val hiddenQuick: Set<Quick> = emptySet(),
    val record: Boolean = true,
    val showText: Boolean = true,
    val retentionDays: Int = 30,
    val excluded: Set<String> = emptySet(),
)

private val Context.store by preferencesDataStore("settings")

private val THEME = stringPreferencesKey("theme")
private val ACCENT = stringPreferencesKey("accent")
private val COMPACT = booleanPreferencesKey("compact")
private val SECTIONS = stringPreferencesKey("sections")
private val HIDDEN_SECTIONS = stringSetPreferencesKey("hiddenSections")
private val HIDDEN_QUICK = stringSetPreferencesKey("hiddenQuick")
private val RECORD = booleanPreferencesKey("record")
private val SHOW_TEXT = booleanPreferencesKey("showText")
private val RETENTION = intPreferencesKey("retentionDays")
private val EXCLUDED = stringSetPreferencesKey("excluded")

private inline fun <reified T : Enum<T>> named(name: String?): T? = enumValues<T>().firstOrNull { it.name == name }

fun read(p: Preferences): Settings {
    val saved = p[SECTIONS]?.split(',')?.mapNotNull { named<Section>(it) }.orEmpty()
    return Settings(
        theme = named<ThemeChoice>(p[THEME]) ?: ThemeChoice.SYSTEM,
        accent = named<Accent>(p[ACCENT]) ?: Accent.BLUE,
        compactTiles = p[COMPACT] ?: false,
        // A section added by a later version shows up at the end.
        sections = (saved + Section.entries).distinct(),
        hiddenSections = p[HIDDEN_SECTIONS].orEmpty().mapNotNull { named<Section>(it) }.toSet(),
        hiddenQuick = p[HIDDEN_QUICK].orEmpty().mapNotNull { named<Quick>(it) }.toSet(),
        record = p[RECORD] ?: true,
        showText = p[SHOW_TEXT] ?: true,
        retentionDays = p[RETENTION] ?: 30,
        excluded = p[EXCLUDED].orEmpty(),
    )
}

private fun MutablePreferences.write(s: Settings) {
    this[THEME] = s.theme.name
    this[ACCENT] = s.accent.name
    this[COMPACT] = s.compactTiles
    this[SECTIONS] = s.sections.joinToString(",") { it.name }
    this[HIDDEN_SECTIONS] = s.hiddenSections.map { it.name }.toSet()
    this[HIDDEN_QUICK] = s.hiddenQuick.map { it.name }.toSet()
    this[RECORD] = s.record
    this[SHOW_TEXT] = s.showText
    this[RETENTION] = s.retentionDays
    this[EXCLUDED] = s.excluded
}

@Singleton
class Prefs @Inject constructor(@ApplicationContext private val context: Context) {
    val settings: Flow<Settings> = context.store.data.map(::read).catch { emit(Settings()) }

    suspend fun current(): Settings = settings.first()

    suspend fun update(change: (Settings) -> Settings) {
        runCatching { context.store.edit { it.write(change(read(it))) } }
    }
}
