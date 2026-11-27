import { Module } from '@nestjs/common';
import { TimerScheduler } from './timer.scheduler';
import { SessionsModule } from '../sessions/sessions.module';
import { DevicesModule } from '../devices/devices.module';

@Module({
  imports: [SessionsModule, DevicesModule],
  providers: [TimerScheduler],
})
export class SchedulerModule {}
