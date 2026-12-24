package com.mysoftwares.controlcenter.di

import android.content.Context
import androidx.room.Room
import com.mysoftwares.controlcenter.data.AppDatabase
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object DataModule {
    @Provides @Singleton
    fun database(@ApplicationContext context: Context): AppDatabase =
        Room.databaseBuilder(context, AppDatabase::class.java, "control-center.db").build()

    @Provides fun notifications(db: AppDatabase) = db.notifications()
    @Provides fun rules(db: AppDatabase) = db.rules()
    @Provides fun reminders(db: AppDatabase) = db.reminders()
}
