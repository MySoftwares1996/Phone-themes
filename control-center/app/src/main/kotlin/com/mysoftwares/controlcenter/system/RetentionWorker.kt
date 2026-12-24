package com.mysoftwares.controlcenter.system

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.mysoftwares.controlcenter.data.NotificationRepository
import dagger.hilt.EntryPoint
import dagger.hilt.InstallIn
import dagger.hilt.android.EntryPointAccessors
import dagger.hilt.components.SingletonComponent
import java.util.concurrent.TimeUnit

/** Once a day, removes history older than the user keeps. */
class RetentionWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    @EntryPoint
    @InstallIn(SingletonComponent::class)
    interface Deps {
        fun notifications(): NotificationRepository
    }

    override suspend fun doWork(): Result = runCatching {
        EntryPointAccessors.fromApplication(applicationContext, Deps::class.java).notifications().cleanUp()
    }.fold({ Result.success() }, { Result.retry() })

    companion object {
        fun schedule(context: Context) {
            runCatching {
                WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                    "retention",
                    ExistingPeriodicWorkPolicy.KEEP,
                    PeriodicWorkRequestBuilder<RetentionWorker>(1, TimeUnit.DAYS).build(),
                )
            }
        }
    }
}
