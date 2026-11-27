import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { v4 as uuidv4 } from 'uuid';

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN?.split(',') ?? ['http://localhost:3001'],
    credentials: true,
  },
  namespace: '/ws',
})
export class SessionsGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(SessionsGateway.name);

  constructor(private jwtService: JwtService) {}

  afterInit() {
    this.logger.log('WebSocket Gateway initialized (multi-tenant room isolation)');
  }

  handleConnection(client: Socket) {
    const deviceId = client.handshake.query?.deviceId as string | undefined;
    const siteId = client.handshake.query?.siteId as string | undefined;
    if (deviceId) {
      client.join(`device:${deviceId}`);
      if (siteId) {
        client.join(`site-devices:${siteId}`);
      }
      this.logger.log(`Android device connected via WS: ${deviceId} (${client.id})`);
      return;
    }

    const token =
      (client.handshake.auth?.token as string | undefined) ||
      (client.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '') as string | undefined);

    if (!token) {
      this.logger.warn(`Dashboard WS rejected (missing token): ${client.id}`);
      client.disconnect(true);
      return;
    }

    try {
      const payload = this.jwtService.verify<{ siteId: string; username: string }>(token, {
        secret: process.env.JWT_SECRET,
      });
      client.join(`site:${payload.siteId}`);
      this.logger.log(`Dashboard client ${payload.username} joined room site:${payload.siteId}`);
    } catch {
      this.logger.warn(`Dashboard WS rejected (invalid token): ${client.id}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('device:ping')
  handleDevicePing(@MessageBody() data: { deviceId?: string }) {
    return { ok: true, serverTime: new Date().toISOString(), deviceId: data?.deviceId };
  }

  private emitToSite(siteId: string | undefined, event: string, data: any) {
    if (!siteId) return;
    this.server.to(`site:${siteId}`).emit(event, data);
  }

  private emitDeviceCommand(
    deviceId: string,
    commandType: string,
    payload: Record<string, any>,
    idempotencyKey: string,
  ) {
    this.server.to(`device:${deviceId}`).emit('device:command', {
      commandId: uuidv4(),
      commandType,
      payload,
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      idempotencyKey,
    });
  }

  @OnEvent('session.started')
  broadcastSessionStarted(data: any) {
    const { session, deviceId, siteId } = data;
    this.emitToSite(siteId ?? session?.siteId, 'session:started', session);
    this.emitDeviceCommand(
      deviceId,
      'START_SESSION',
      {
        sessionId: session.id,
        startedAt: session.startedAt,
        expiresAt: session.expiresAt,
        durationSeconds: session.durationSeconds,
        lockMode: session.lockMode,
      },
      `start-${session.id}`,
    );
  }

  @OnEvent('session.paused')
  broadcastSessionPaused(data: any) {
    const { session, deviceId, siteId } = data;
    this.emitToSite(siteId ?? session?.siteId, 'session:paused', session);
    this.emitDeviceCommand(
      deviceId,
      'PAUSE_SESSION',
      {
        sessionId: session.id,
        remainingSeconds: session.remainingSeconds,
      },
      `pause-${session.id}-${session.pausedAt}`,
    );
  }

  @OnEvent('session.resumed')
  broadcastSessionResumed(data: any) {
    const { session, deviceId, siteId } = data;
    this.emitToSite(siteId ?? session?.siteId, 'session:resumed', session);
    this.emitDeviceCommand(
      deviceId,
      'RESUME_SESSION',
      {
        sessionId: session.id,
        expiresAt: session.expiresAt,
      },
      `resume-${session.id}-${session.resumedAt}`,
    );
  }

  @OnEvent('session.extended')
  broadcastSessionExtended(data: any) {
    const { session, deviceId, siteId, addSeconds } = data;
    this.emitToSite(siteId ?? session?.siteId, 'session:extended', session);
    this.emitDeviceCommand(
      deviceId,
      'EXTEND_SESSION',
      {
        sessionId: session.id,
        expiresAt: session.expiresAt,
        additionalSeconds: addSeconds,
      },
      `extend-${session.id}-${Date.now()}`,
    );
  }

  @OnEvent('session.stopped')
  broadcastSessionStopped(data: any) {
    const { session, deviceId, siteId } = data;
    this.emitToSite(siteId ?? session?.siteId, 'session:stopped', session);
    this.emitDeviceCommand(
      deviceId,
      'STOP_SESSION',
      { sessionId: session.id },
      `stop-${session.id}`,
    );
  }

  @OnEvent('session.expired')
  broadcastSessionExpired(data: any) {
    const { session, deviceId, siteId, lockMode } = data;
    this.emitToSite(siteId ?? session?.siteId, 'session:expired', session);
    this.emitDeviceCommand(
      deviceId,
      'LOCK_SCREEN',
      { sessionId: session.id, lockMode },
      `lock-${session.id}`,
    );
  }

  @OnEvent('device.lock')
  broadcastDeviceLock(data: { deviceId: string; siteId?: string; lockMode: string; reason: string }) {
    this.emitDeviceCommand(
      data.deviceId,
      'LOCK_SCREEN',
      { lockMode: data.lockMode, reason: data.reason },
      `manual-lock-${data.deviceId}-${Date.now()}`,
    );
    this.emitToSite(data.siteId, 'device:status', { deviceId: data.deviceId, lockMode: data.lockMode });
  }

  @OnEvent('device.unlock')
  broadcastDeviceUnlock(data: { deviceId: string; siteId?: string }) {
    this.emitDeviceCommand(
      data.deviceId,
      'UNLOCK_SCREEN',
      {},
      `manual-unlock-${data.deviceId}-${Date.now()}`,
    );
    this.emitToSite(data.siteId, 'device:status', { deviceId: data.deviceId, lockMode: 'NORMAL' });
  }

  @OnEvent('device.lock_mode_changed')
  broadcastLockModeChanged(data: { deviceId: string; lockMode: string }) {
    this.emitDeviceCommand(
      data.deviceId,
      'SET_LOCK_MODE',
      { lockMode: data.lockMode },
      `lock-mode-${data.deviceId}-${Date.now()}`,
    );
  }

  @OnEvent('device.approved')
  broadcastDeviceApproved(data: { deviceId: string; siteId?: string }) {
    this.emitToSite(data.siteId, 'device:approved', data);
  }

  @OnEvent('config.banner_updated')
  broadcastBannerConfigUpdated(data: { siteId: string; bannerConfig: Record<string, any> }) {
    this.server.to(`site-devices:${data.siteId}`).emit('device:command', {
      commandId: uuidv4(),
      commandType: 'UPDATE_CONFIG',
      payload: { bannerConfig: data.bannerConfig },
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      idempotencyKey: `banner-cfg-${data.siteId}-${Date.now()}`,
    });
  }
}
