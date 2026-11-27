import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from './common/prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { DevicesModule } from './devices/devices.module';
import { SessionsModule } from './sessions/sessions.module';
import { PackagesModule } from './packages/packages.module';
import { SitesModule } from './sites/sites.module';
import { UsersModule } from './users/users.module';
import { AuditModule } from './audit/audit.module';
import { MqttModule } from './mqtt/mqtt.module';
import { WebsocketModule } from './websocket/websocket.module';
import { SchedulerModule } from './scheduler/scheduler.module';
import { CloudSyncModule } from './cloud-sync/cloud-sync.module';
import { SettingsModule } from './settings/settings.module';
import { HealthController } from './common/health/health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    ThrottlerModule.forRoot([
      {
        name: 'short',
        ttl: 1000,
        limit: 10,
      },
      {
        name: 'medium',
        ttl: 10000,
        limit: 50,
      },
      {
        name: 'long',
        ttl: 60000,
        limit: parseInt(process.env.RATE_LIMIT_MAX ?? '100'),
      },
    ]),
    EventEmitterModule.forRoot({
      wildcard: true,
      delimiter: '.',
      maxListeners: 20,
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    DevicesModule,
    SessionsModule,
    PackagesModule,
    SitesModule,
    UsersModule,
    AuditModule,
    MqttModule,
    WebsocketModule,
    SchedulerModule,
    CloudSyncModule,
    SettingsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
