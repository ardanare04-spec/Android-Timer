import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SessionsService } from '../sessions/sessions.service';
import { DevicesService } from '../devices/devices.service';

@Injectable()
export class TimerScheduler {
  private readonly logger = new Logger(TimerScheduler.name);

  constructor(
    private sessionsService: SessionsService,
    private devicesService: DevicesService,
  ) {}

  // Check for expired sessions every 10 seconds
  @Cron('*/10 * * * * *')
  async checkExpiredSessions() {
    try {
      await this.sessionsService.expireOverdueSessions();
    } catch (err) {
      this.logger.error(`Error checking expired sessions: ${err}`);
    }
  }

  // Mark stale devices offline every 30 seconds
  @Cron('*/30 * * * * *')
  async checkOfflineDevices() {
    try {
      await this.devicesService.markStaleDevicesOffline(90);
    } catch (err) {
      this.logger.error(`Error checking offline devices: ${err}`);
    }
  }
}
