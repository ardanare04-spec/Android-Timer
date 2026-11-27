import { Test, TestingModule } from '@nestjs/testing';
import { SessionsService } from './sessions.service';
import { PrismaService } from '../common/prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConflictException, BadRequestException, NotFoundException } from '@nestjs/common';
import { OverlayMode, SessionStatus } from '@prisma/client';

describe('SessionsService (Unit)', () => {
  let service: SessionsService;
  let prisma: any;
  let eventEmitter: any;

  const mockDevice = {
    id: 'device-1',
    siteId: 'site-1',
    status: 'ACTIVE',
    isOnline: true,
    defaultLockMode: OverlayMode.BLACK_SCREEN,
  };

  beforeEach(async () => {
    prisma = {
      session: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
      device: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      package: {
        findUnique: jest.fn(),
      },
      $transaction: jest.fn((fn) => fn(prisma)),
    };

    eventEmitter = { emit: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: EventEmitter2, useValue: eventEmitter },
      ],
    }).compile();

    service = module.get<SessionsService>(SessionsService);
  });

  it('should start a session with authoritative server timestamps', async () => {
    prisma.session.findUnique.mockResolvedValue(null);
    prisma.device.findUnique.mockResolvedValue(mockDevice);
    prisma.session.findFirst.mockResolvedValue(null);
    prisma.session.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'sess-1', ...data }));
    prisma.device.update.mockResolvedValue(mockDevice);

    const result = await service.start(
      { deviceId: 'device-1', durationSeconds: 3600, idempotencyKey: 'key-1' },
      'user-1',
      'site-1',
    );

    expect(result.status).toBe(SessionStatus.ACTIVE);
    expect(result.durationSeconds).toBe(3600);
    expect(result.expiresAt).toBeInstanceOf(Date);
    expect(eventEmitter.emit).toHaveBeenCalledWith('session.started', expect.any(Object));
  });

  it('should return existing session on duplicate idempotencyKey', async () => {
    const existing = { id: 'sess-existing', status: SessionStatus.ACTIVE };
    prisma.session.findUnique.mockResolvedValue(existing);

    const result = await service.start(
      { deviceId: 'device-1', durationSeconds: 3600, idempotencyKey: 'dup-key' },
      'user-1',
      'site-1',
    );

    expect(result).toBe(existing);
    expect(prisma.session.create).not.toHaveBeenCalled();
  });

  it('should reject starting session if device already has active session', async () => {
    prisma.session.findUnique.mockResolvedValue(null);
    prisma.device.findUnique.mockResolvedValue(mockDevice);
    prisma.session.findFirst.mockResolvedValue({ id: 'active-1', status: SessionStatus.ACTIVE });

    await expect(
      service.start({ deviceId: 'device-1', durationSeconds: 1800, idempotencyKey: 'key-2' }, 'user-1', 'site-1'),
    ).rejects.toThrow(ConflictException);
  });

  it('should pause an active session and compute remainingSeconds', async () => {
    const future = new Date(Date.now() + 600 * 1000);
    prisma.session.findUnique.mockResolvedValue({
      id: 'sess-1',
      siteId: 'site-1',
      deviceId: 'device-1',
      status: SessionStatus.ACTIVE,
      expiresAt: future,
    });
    prisma.session.update.mockImplementation(({ data }: any) => Promise.resolve({ id: 'sess-1', ...data }));

    const result = await service.pause('sess-1', 'user-1', 'site-1');
    expect(result.status).toBe(SessionStatus.PAUSED);
    expect(result.remainingSeconds).toBeGreaterThan(590);
    expect(result.remainingSeconds).toBeLessThanOrEqual(600);
    expect(eventEmitter.emit).toHaveBeenCalledWith('session.paused', expect.any(Object));
  });

  it('should resume a paused session and calculate new expiresAt', async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: 'sess-1',
      siteId: 'site-1',
      deviceId: 'device-1',
      status: SessionStatus.PAUSED,
      remainingSeconds: 300,
    });
    prisma.session.update.mockImplementation(({ data }: any) => Promise.resolve({ id: 'sess-1', ...data }));

    const result = await service.resume('sess-1', 'user-1', 'site-1');
    expect(result.status).toBe(SessionStatus.ACTIVE);
    expect(result.expiresAt).toBeInstanceOf(Date);
    expect(eventEmitter.emit).toHaveBeenCalledWith('session.resumed', expect.any(Object));
  });

  it('should extend an active session', async () => {
    const expiresAt = new Date(Date.now() + 1000 * 1000);
    prisma.session.findUnique.mockResolvedValue({
      id: 'sess-1',
      siteId: 'site-1',
      deviceId: 'device-1',
      status: SessionStatus.ACTIVE,
      expiresAt,
    });
    prisma.session.update.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'sess-1', expiresAt: data.expiresAt, extendedSeconds: 600 }),
    );

    const result = await service.extend('sess-1', { additionalSeconds: 600 }, 'user-1', 'site-1');
    expect(result.expiresAt!.getTime()).toBe(expiresAt.getTime() + 600 * 1000);
    expect(eventEmitter.emit).toHaveBeenCalledWith('session.extended', expect.any(Object));
  });

  it('should stop an active session and reset overlay to NORMAL', async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: 'sess-1',
      siteId: 'site-1',
      deviceId: 'device-1',
      status: SessionStatus.ACTIVE,
      expiresAt: new Date(),
    });
    prisma.session.update.mockResolvedValue({ id: 'sess-1', status: SessionStatus.STOPPED });
    prisma.device.update.mockResolvedValue(mockDevice);

    const result = await service.stop('sess-1', 'user-1', 'site-1');
    expect(result.status).toBe(SessionStatus.STOPPED);
    expect(prisma.device.update).toHaveBeenCalledWith({
      where: { id: 'device-1' },
      data: { currentOverlayMode: 'NORMAL' },
    });
  });

  it('should throw NotFoundException if session does not exist', async () => {
    prisma.session.findUnique.mockResolvedValue(null);
    await expect(service.pause('missing', 'user-1', 'site-1')).rejects.toThrow(NotFoundException);
  });

  it('should reject resume if remainingSeconds <= 0', async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: 'sess-1',
      siteId: 'site-1',
      deviceId: 'device-1',
      status: SessionStatus.PAUSED,
      remainingSeconds: 0,
    });
    await expect(service.resume('sess-1', 'user-1', 'site-1')).rejects.toThrow(BadRequestException);
  });
});
