package com.mysoftwares.controlcenter.ui

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map

enum class ThemeChoice { SYSTEM, LIGHT, DARK }

private val Context.settings by preferencesDataStore("settings")
private val THEME = stringPreferencesKey("theme")

class ThemeStore(private val context: Context) {
    val choice: Flow<ThemeChoice> = context.settings.data
        .map { p -> ThemeChoice.entries.firstOrNull { it.name == p[THEME] } ?: ThemeChoice.SYSTEM }
        .catch { emit(ThemeChoice.SYSTEM) }

    suspend fun set(choice: ThemeChoice) {
        runCatching { context.settings.edit { it[THEME] = choice.name } }
    }
}
