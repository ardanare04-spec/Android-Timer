import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { Session, SessionStatus, Prisma } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { StartSessionDto } from './dto/start-session.dto';
import { ExtendSessionDto } from './dto/extend-session.dto';
import { EventEmitter2 } from '@nestjs/event-emitter';

@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);

  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
  ) {}

  // ---------------------------------------------------------
  // START session — Server is authoritative
  // ---------------------------------------------------------
  async start(dto: StartSessionDto, userId: string, siteId: string): Promise<Session> {
    const { deviceId, packageId, durationSeconds, idempotencyKey, lockMode, notes } = dto;

    // Idempotency check
    const existing = await this.prisma.session.findUnique({
      where: { idempotencyKey: idempotencyKey ?? `start-${deviceId}-${Date.now()}` },
    });
    if (existing) return existing;

    // Verify device
    const device = await this.prisma.device.findUnique({ where: { id: deviceId } });
    if (!device) throw new NotFoundException(`Device ${deviceId} not found`);
    if (device.siteId !== siteId) throw new ForbiddenException('Device belongs to another site');
    if (device.status !== 'ACTIVE') throw new BadRequestException(`Device is ${device.status}`);
    if (!device.isOnline) this.logger.warn(`Starting session on offline device ${deviceId}`);

    // Check no active session
    const activeSession = await this.prisma.session.findFirst({
      where: { deviceId, status: { in: ['ACTIVE', 'PAUSED'] } },
    });
    if (activeSession) {
      throw new ConflictException(
        `Device already has an active session: ${activeSession.id}`,
      );
    }

    // Determine duration
    let duration = durationSeconds;
    if (!duration && packageId) {
      const pkg = await this.prisma.package.findUnique({ where: { id: packageId } });
      if (!pkg || !pkg.isActive) throw new NotFoundException('Package not found or inactive');
      duration = pkg.durationSeconds;
    }
    if (!duration) throw new BadRequestException('durationSeconds or packageId required');

    // Create session in transaction
    const now = new Date();
    const expiresAt = new Date(now.getTime() + duration * 1000);

    const session = await this.prisma.$transaction(async (tx) => {
      const s = await tx.session.create({
        data: {
          siteId,
          deviceId,
          userId,
          packageId: packageId ?? null,
          status: SessionStatus.ACTIVE,
          startedAt: now,
          expiresAt,
          durationSeconds: duration!,
          remainingSeconds: duration,
          idempotencyKey: dto.idempotencyKey ?? uuidv4(),
          lockMode: lockMode ?? device.defaultLockMode,
          notes: notes ?? null,
        },
      });

      // Update device overlay mode to NORMAL when session starts
      await tx.device.update({
        where: { id: deviceId },
        data: { currentOverlayMode: 'NORMAL' },
      });

      return s;
    });

    this.logger.log(
      `Session started: ${session.id} device=${deviceId} duration=${duration}s expires=${expiresAt.toISOString()}`,
    );

    // Emit event for MQTT
    this.eventEmitter.emit('session.started', {
      session,
      deviceId,
      siteId,
    });

    return session;
  }

  // ---------------------------------------------------------
  // PAUSE session
  // ---------------------------------------------------------
  async pause(sessionId: string, userId: string, siteId: string): Promise<Session> {
    const session = await this.getActiveSession(sessionId, siteId);
    if (session.status !== SessionStatus.ACTIVE) {
      throw new ConflictException(`Session is ${session.status}, cannot pause`);
    }

    const now = new Date();
    const remainingMs = (session.expiresAt?.getTime() ?? 0) - now.getTime();
    const remainingSeconds = Math.max(0, Math.floor(remainingMs / 1000));

    const updated = await this.prisma.$transaction(async (tx) => {
      return tx.session.update({
        where: { id: sessionId },
        data: {
          status: SessionStatus.PAUSED,
          pausedAt: now,
          remainingSeconds,
          expiresAt: null,
        },
      });
    });

    this.logger.log(`Session paused: ${sessionId} remaining=${remainingSeconds}s`);
    this.eventEmitter.emit('session.paused', { session: updated, deviceId: session.deviceId, siteId });
    return updated;
  }

  // ---------------------------------------------------------
  // RESUME session
  // ---------------------------------------------------------
  async resume(sessionId: string, userId: string, siteId: string): Promise<Session> {
    const session = await this.getActiveSession(sessionId, siteId);
    if (session.status !== SessionStatus.PAUSED) {
      throw new ConflictException(`Session is ${session.status}, cannot resume`);
    }
    if (!session.remainingSeconds || session.remainingSeconds <= 0) {
      throw new BadRequestException('No remaining time to resume');
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + session.remainingSeconds * 1000);

    const updated = await this.prisma.$transaction(async (tx) => {
      return tx.session.update({
        where: { id: sessionId },
        data: {
          status: SessionStatus.ACTIVE,
          resumedAt: now,
          expiresAt,
          pausedAt: null,
        },
      });
    });

    this.logger.log(`Session resumed: ${sessionId} new_expires=${expiresAt.toISOString()}`);
    this.eventEmitter.emit('session.resumed', { session: updated, deviceId: session.deviceId, siteId });
    return updated;
  }

  // ---------------------------------------------------------
  // EXTEND session
  // ---------------------------------------------------------
  async extend(sessionId: string, dto: ExtendSessionDto, userId: string, siteId: string): Promise<Session> {
    const session = await this.getActiveSession(sessionId, siteId);
    if (session.status !== SessionStatus.ACTIVE && session.status !== SessionStatus.PAUSED) {
      throw new ConflictException(`Session is ${session.status}, cannot extend`);
    }

    const addSeconds = dto.additionalSeconds;
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      if (session.status === SessionStatus.ACTIVE && session.expiresAt) {
        const newExpires = new Date(session.expiresAt.getTime() + addSeconds * 1000);
        return tx.session.update({
          where: { id: sessionId },
          data: {
            expiresAt: newExpires,
            extendedSeconds: { increment: addSeconds },
          },
        });
      } else {
        // Paused — just add to remaining
        return tx.session.update({
          where: { id: sessionId },
          data: {
            remainingSeconds: { increment: addSeconds },
            extendedSeconds: { increment: addSeconds },
          },
        });
      }
    });

    this.logger.log(`Session extended: ${sessionId} +${addSeconds}s`);
    this.eventEmitter.emit('session.extended', { session: updated, deviceId: session.deviceId, siteId, addSeconds });
    return updated;
  }

  // ---------------------------------------------------------
  // STOP session
  // ---------------------------------------------------------
  async stop(sessionId: string, userId: string, siteId: string): Promise<Session> {
    const session = await this.getActiveSession(sessionId, siteId);
    if (session.status === SessionStatus.STOPPED || session.status === SessionStatus.EXPIRED) {
      throw new ConflictException(`Session is already ${session.status}`);
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const s = await tx.session.update({
        where: { id: sessionId },
        data: {
          status: SessionStatus.STOPPED,
          stoppedAt: now,
          remainingSeconds: 0,
          expiresAt: session.expiresAt, // keep original
        },
      });

      // Reset device overlay
      await tx.device.update({
        where: { id: session.deviceId },
        data: { currentOverlayMode: 'NORMAL' },
      });

      return s;
    });

    this.logger.log(`Session stopped: ${sessionId}`);
    this.eventEmitter.emit('session.stopped', { session: updated, deviceId: session.deviceId, siteId });
    return updated;
  }

  // ---------------------------------------------------------
  // Mark session expired (called by timer engine/scheduled job)
  // ---------------------------------------------------------
  async markExpired(sessionId: string): Promise<Session> {
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session || session.status !== SessionStatus.ACTIVE) {
      throw new BadRequestException('Session not active');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const s = await tx.session.update({
        where: { id: sessionId },
        data: {
          status: SessionStatus.EXPIRED,
          expiredAt: new Date(),
          remainingSeconds: 0,
        },
      });

      // Update device overlay mode
      await tx.device.update({
        where: { id: session.deviceId },
        data: { currentOverlayMode: session.lockMode },
      });

      return s;
    });

    this.logger.log(`Session expired: ${sessionId} device=${session.deviceId}`);
    this.eventEmitter.emit('session.expired', {
      session: updated,
      deviceId: session.deviceId,
      siteId: session.siteId,
      lockMode: session.lockMode,
    });

    return updated;
  }

  // ---------------------------------------------------------
  // Get active sessions for site
  // ---------------------------------------------------------
  async findActive(siteId: string): Promise<Session[]> {
    return this.prisma.session.findMany({
      where: { siteId, status: { in: ['ACTIVE', 'PAUSED'] } },
      include: {
        device: true,
        user: { select: { id: true, username: true, fullName: true } },
        package: true,
      },
      orderBy: { startedAt: 'desc' },
    });
  }

  // ---------------------------------------------------------
  // Get session history
  // ---------------------------------------------------------
  async findHistory(siteId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.prisma.session.findMany({
        where: { siteId, status: { in: ['EXPIRED', 'STOPPED'] } },
        include: {
          device: { select: { id: true, name: true } },
          user: { select: { id: true, username: true, fullName: true } },
          package: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.session.count({
        where: { siteId, status: { in: ['EXPIRED', 'STOPPED'] } },
      }),
    ]);
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  // ---------------------------------------------------------
  // Get single session
  // ---------------------------------------------------------
  async findOne(id: string, siteId?: string): Promise<Session> {
    const session = await this.prisma.session.findUnique({
      where: { id },
      include: { device: true, user: true, package: true },
    });
    if (!session) throw new NotFoundException(`Session ${id} not found`);
    if (siteId && session.siteId !== siteId) throw new ForbiddenException('Access denied');
    return session;
  }

  // ---------------------------------------------------------
  // Check and expire sessions that are past expiry time
  // ---------------------------------------------------------
  async expireOverdueSessions(): Promise<void> {
    const overdue = await this.prisma.session.findMany({
      where: {
        status: SessionStatus.ACTIVE,
        expiresAt: { lt: new Date() },
      },
    });

    for (const session of overdue) {
      try {
        await this.markExpired(session.id);
      } catch (err) {
        this.logger.error(`Failed to expire session ${session.id}: ${err}`);
      }
    }
  }

  // ---------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------
  private async getActiveSession(sessionId: string, siteId: string): Promise<Session> {
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session) throw new NotFoundException(`Session ${sessionId} not found`);
    if (session.siteId !== siteId) throw new ForbiddenException('Access denied');
    return session;
  }
}
