package com.billingtimer.agent.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import com.billingtimer.agent.data.local.dao.BillingDao
import com.billingtimer.agent.data.local.entity.CommandDeduplicationEntity
import com.billingtimer.agent.data.local.entity.DeviceConfigEntity
import com.billingtimer.agent.data.local.entity.PendingEventEntity
import com.billingtimer.agent.data.local.entity.SessionEntity

@Database(
    entities = [
        DeviceConfigEntity::class,
        SessionEntity::class,
        PendingEventEntity::class,
        CommandDeduplicationEntity::class,
    ],
    version = 1,
    exportSchema = false,
)
abstract class BillingDatabase : RoomDatabase() {
    abstract fun billingDao(): BillingDao

    companion object {
        @Volatile
        private var INSTANCE: BillingDatabase? = null

        fun getInstance(context: Context): BillingDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    BillingDatabase::class.java,
                    "billing_agent_cache.db"
                )
                    .fallbackToDestructiveMigration()
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}
