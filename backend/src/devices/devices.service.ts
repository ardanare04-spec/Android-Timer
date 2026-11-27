import {
  Injectable,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { Device, DeviceStatus, Prisma } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import * as argon2 from 'argon2';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { HeartbeatDto } from './dto/heartbeat.dto';
import { DeviceCapabilitiesDto } from './dto/device-capabilities.dto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SettingsService } from '../settings/settings.service';

@Injectable()
export class DevicesService {
  private readonly logger = new Logger(DevicesService.name);

  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
    private settingsService: SettingsService,
  ) {}

  // ---------------------------------------------------------
  // Register a new device (called from Android)
  // ---------------------------------------------------------
  async register(dto: RegisterDeviceDto): Promise<{
    deviceId: string;
    deviceSecret: string;
    pairingCode: string;
    pairingExpiresAt: Date;
    status: string;
  }> {
    // Check if device UUID already registered
    const existing = await this.prisma.device.findUnique({
      where: { deviceUuid: dto.deviceUuid },
    });

    if (existing && existing.status !== DeviceStatus.PENDING) {
      throw new ConflictException(`Device ${dto.deviceUuid} already registered`);
    }

    // Generate device secret
    const deviceSecret = uuidv4() + '-' + uuidv4();
    const deviceSecretHash = await argon2.hash(deviceSecret, {
      type: argon2.argon2id,
    });

    // Generate 6-char pairing code
    const pairingCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    const pairingExpiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 min

    if (existing) {
      // Re-register pending device
      await this.prisma.device.update({
        where: { id: existing.id },
        data: {
          deviceSecret: deviceSecretHash,
          pairingCode,
          pairingExpiresAt,
          androidVersion: dto.androidVersion,
          sdkVersion: dto.sdkVersion,
          manufacturer: dto.manufacturer,
          model: dto.model,
          appVersion: dto.appVersion,
          ipAddress: dto.ipAddress,
        },
      });
      return {
        deviceId: existing.id,
        deviceSecret,
        pairingCode,
        pairingExpiresAt,
        status: DeviceStatus.PENDING,
      };
    }

    // Find the site (use first active site for now, or use siteCode if provided)
    const site = dto.siteCode
      ? await this.prisma.site.findUnique({ where: { code: dto.siteCode } })
      : await this.prisma.site.findFirst({ where: { isActive: true } });

    if (!site) throw new BadRequestException('No active site found');

    const device = await this.prisma.device.create({
      data: {
        siteId: site.id,
        deviceUuid: dto.deviceUuid,
        deviceSecret: deviceSecretHash,
        name: dto.name ?? `Device-${dto.manufacturer ?? 'Unknown'}-${Date.now()}`,
        status: DeviceStatus.PENDING,
        pairingCode,
        pairingExpiresAt,
        androidVersion: dto.androidVersion,
        sdkVersion: dto.sdkVersion,
        manufacturer: dto.manufacturer,
        model: dto.model,
        appVersion: dto.appVersion,
        ipAddress: dto.ipAddress,
        deviceSettings: {
          create: {
            defaultLockMode: 'BLACK_SCREEN',
            heartbeatInterval: 30,
            offlineThreshold: 90,
            autoLockOnExpiry: true,
          },
        },
      },
    });

    this.logger.log(`Device registered: ${dto.deviceUuid} - pairing: ${pairingCode}`);

    return {
      deviceId: device.id,
      deviceSecret,
      pairingCode,
      pairingExpiresAt,
      status: DeviceStatus.PENDING,
    };
  }

  // ---------------------------------------------------------
  // Approve device pairing (called by admin from dashboard)
  // ---------------------------------------------------------
  async approvePairing(pairingCode: string, adminSiteId: string, deviceName?: string): Promise<Device> {
    const device = await this.prisma.device.findUnique({
      where: { pairingCode },
    });

    if (!device) throw new NotFoundException('Invalid pairing code');
    if (device.status !== DeviceStatus.PENDING) {
      throw new ConflictException('Device is not in pending state');
    }
    if (device.pairingExpiresAt && device.pairingExpiresAt < new Date()) {
      throw new BadRequestException('Pairing code has expired');
    }
    if (device.siteId !== adminSiteId) {
      throw new ForbiddenException('Device belongs to a different site');
    }

    const updated = await this.prisma.device.update({
      where: { id: device.id },
      data: {
        status: DeviceStatus.ACTIVE,
        pairingCode: null,
        pairingExpiresAt: null,
        name: deviceName ?? device.name,
      },
    });

    this.eventEmitter.emit('device.approved', { deviceId: device.id, siteId: device.siteId });
    this.logger.log(`Device approved: ${device.deviceUuid}`);
    return updated;
  }

  // ---------------------------------------------------------
  // Heartbeat from Android
  // ---------------------------------------------------------
  async heartbeat(deviceId: string, dto: HeartbeatDto): Promise<{ ok: boolean; serverTime: string }> {
    const device = await this.prisma.device.findUnique({ where: { id: deviceId } });
    if (!device || device.status === DeviceStatus.BANNED) {
      throw new ForbiddenException('Device not found or banned');
    }

    await this.prisma.device.update({
      where: { id: deviceId },
      data: {
        isOnline: true,
        lastSeenAt: new Date(),
        ipAddress: dto.ipAddress ?? device.ipAddress,
        foregroundServiceActive: dto.foregroundServiceActive ?? device.foregroundServiceActive,
      },
    });

    // Record heartbeat event
    await this.prisma.deviceEvent.create({
      data: {
        deviceId,
        eventType: 'HEARTBEAT',
        payload: { sessionId: dto.sessionId, remainingSeconds: dto.remainingSeconds },
      },
    });

    return { ok: true, serverTime: new Date().toISOString() };
  }

  // ---------------------------------------------------------
  // Update device capabilities
  // ---------------------------------------------------------
  async updateCapabilities(deviceId: string, dto: DeviceCapabilitiesDto): Promise<void> {
    await this.prisma.device.update({
      where: { id: deviceId },
      data: {
        overlaySupported: dto.overlaySupported,
        overlayPermissionGranted: dto.overlayPermissionGranted,
        sleepSupported: dto.sleepSupported,
        bootReceiverSupported: dto.bootReceiverSupported,
        foregroundServiceActive: dto.foregroundServiceActive,
        deviceOwnerActive: dto.deviceOwnerActive,
        androidVersion: dto.androidVersion,
        sdkVersion: dto.sdkVersion,
        appVersion: dto.appVersion,
      },
    });

    await this.prisma.deviceEvent.create({
      data: {
        deviceId,
        eventType: 'CAPABILITY_REPORT',
        payload: dto as unknown as Prisma.InputJsonValue,
      },
    });
  }

  // ---------------------------------------------------------
  // Mark devices offline (called by scheduled job)
  // ---------------------------------------------------------
  async markStaleDevicesOffline(offlineThresholdSeconds = 90): Promise<void> {
    const threshold = new Date(Date.now() - offlineThresholdSeconds * 1000);
    const result = await this.prisma.device.updateMany({
      where: {
        isOnline: true,
        lastSeenAt: { lt: threshold },
      },
      data: { isOnline: false },
    });
    if (result.count > 0) {
      this.logger.warn(`Marked ${result.count} devices offline`);
    }
  }

  // ---------------------------------------------------------
  // Get all devices for a site
  // ---------------------------------------------------------
  async findAll(siteId: string): Promise<Device[]> {
    return this.prisma.device.findMany({
      where: { siteId },
      include: {
        deviceSettings: true,
        sessions: {
          where: { status: { in: ['ACTIVE', 'PAUSED'] } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  // ---------------------------------------------------------
  // Get single device
  // ---------------------------------------------------------
  async findOne(id: string, siteId?: string): Promise<Device> {
    const device = await this.prisma.device.findUnique({
      where: { id },
      include: { deviceSettings: true },
    });
    if (!device) throw new NotFoundException(`Device ${id} not found`);
    if (siteId && device.siteId !== siteId) throw new ForbiddenException('Access denied');
    return device;
  }

  // ---------------------------------------------------------
  // Find by device UUID (used for auth)
  // ---------------------------------------------------------
  async findByDeviceUuid(deviceUuid: string): Promise<Device | null> {
    return this.prisma.device.findUnique({ where: { deviceUuid } });
  }

  // ---------------------------------------------------------
  // Update device name
  // ---------------------------------------------------------
  async updateName(id: string, name: string, siteId: string): Promise<Device> {
    await this.findOne(id, siteId);
    return this.prisma.device.update({ where: { id }, data: { name } });
  }

  // ---------------------------------------------------------
  // Delete device
  // ---------------------------------------------------------
  async remove(id: string, siteId: string): Promise<void> {
    const device = await this.findOne(id, siteId);
    
    // Check no active session
    const activeSession = await this.prisma.session.findFirst({
      where: { deviceId: id, status: { in: ['ACTIVE', 'PAUSED'] } },
    });
    if (activeSession) {
      throw new ConflictException('Cannot delete device with an active session');
    }

    await this.prisma.device.delete({ where: { id: device.id } });
    this.logger.log(`Device deleted: ${id}`);
  }

  // ---------------------------------------------------------
  // Record event from Android
  // ---------------------------------------------------------
  async recordEvent(deviceId: string, eventType: string, payload?: any): Promise<void> {
    await this.prisma.deviceEvent.create({
      data: {
        deviceId,
        eventType: eventType as any,
        payload,
      },
    });
  }

  // ---------------------------------------------------------
  // Get device diagnostics
  // ---------------------------------------------------------
  async getDiagnostics(id: string, siteId: string) {
    const device = await this.findOne(id, siteId);
    const recentEvents = await this.prisma.deviceEvent.findMany({
      where: { deviceId: id },
      orderBy: { occurredAt: 'desc' },
      take: 50,
    });
    const activeSession = await this.prisma.session.findFirst({
      where: { deviceId: id, status: { in: ['ACTIVE', 'PAUSED'] } },
    });
    return { device, recentEvents, activeSession };
  }

  // ---------------------------------------------------------
  // Reconnect & sync state for Android device
  // ---------------------------------------------------------
  async reconnect(deviceId: string) {
    const device = await this.prisma.device.update({
      where: { id: deviceId },
      data: { isOnline: true, lastSeenAt: new Date() },
      include: { deviceSettings: true },
    });

    const activeSession = await this.prisma.session.findFirst({
      where: { deviceId, status: { in: ['ACTIVE', 'PAUSED'] } },
      include: { package: true },
    });

    const bannerConfig = await this.settingsService.getBannerConfig(device.siteId);

    await this.recordEvent(deviceId, 'CONNECTED', { reason: 'reconnect' });

    return {
      serverTime: new Date().toISOString(),
      deviceStatus: device.status,
      currentOverlayMode: device.currentOverlayMode,
      defaultLockMode: device.defaultLockMode,
      settings: device.deviceSettings,
      bannerConfig,
      activeSession,
    };
  }

  // ---------------------------------------------------------
  // Lock / Unlock / Lock-mode controls
  // ---------------------------------------------------------
  async lockDevice(id: string, siteId: string, lockMode?: 'NORMAL' | 'BLACK_SCREEN' | 'SLEEP', reason?: string) {
    const device = await this.findOne(id, siteId);
    const targetMode = lockMode ?? device.defaultLockMode;

    if (targetMode === 'SLEEP' && !device.sleepSupported) {
      throw new BadRequestException('Device does not support SLEEP mode; use BLACK_SCREEN');
    }

    const updated = await this.prisma.device.update({
      where: { id },
      data: { currentOverlayMode: targetMode },
    });

    this.eventEmitter.emit('device.lock', {
      deviceId: id,
      siteId,
      lockMode: targetMode,
      reason: reason ?? 'manual',
    });

    this.logger.log(`Device locked: ${id} mode=${targetMode}`);
    return updated;
  }

  async unlockDevice(id: string, siteId: string) {
    await this.findOne(id, siteId);
    const updated = await this.prisma.device.update({
      where: { id },
      data: { currentOverlayMode: 'NORMAL' },
    });

    this.eventEmitter.emit('device.unlock', { deviceId: id, siteId });
    this.logger.log(`Device unlocked: ${id}`);
    return updated;
  }

  async setLockMode(id: string, siteId: string, lockMode: 'NORMAL' | 'BLACK_SCREEN' | 'SLEEP') {
    const device = await this.findOne(id, siteId);
    if (lockMode === 'SLEEP' && !device.sleepSupported) {
      throw new BadRequestException('Device does not support SLEEP mode');
    }

    const [updated] = await this.prisma.$transaction([
      this.prisma.device.update({
        where: { id },
        data: { defaultLockMode: lockMode },
      }),
      this.prisma.deviceSettings.upsert({
        where: { deviceId: id },
        create: { deviceId: id, defaultLockMode: lockMode },
        update: { defaultLockMode: lockMode },
      }),
    ]);

    this.eventEmitter.emit('device.lock_mode_changed', { deviceId: id, siteId, lockMode });
    return updated;
  }

  async getLockStatus(id: string, siteId: string) {
    const device = await this.findOne(id, siteId);
    return {
      deviceId: device.id,
      currentOverlayMode: device.currentOverlayMode,
      defaultLockMode: device.defaultLockMode,
      overlaySupported: device.overlaySupported,
      overlayPermissionGranted: device.overlayPermissionGranted,
      sleepSupported: device.sleepSupported,
    };
  }
}
