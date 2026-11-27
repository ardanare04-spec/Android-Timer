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

  afterInit() {
    this.logger.log('WebSocket Gateway initialized');
  }

  handleConnection(client: Socket) {
    const deviceId = client.handshake.query?.deviceId as string | undefined;
    if (deviceId) {
      client.join(`device:${deviceId}`);
      this.logger.log(`Android device connected via WS: ${deviceId} (${client.id})`);
    } else {
      this.logger.log(`Dashboard client connected: ${client.id}`);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('device:ping')
  handleDevicePing(@MessageBody() data: { deviceId?: string }) {
    return { ok: true, serverTime: new Date().toISOString(), deviceId: data?.deviceId };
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
    const { session, deviceId } = data;
    this.server.emit('session:started', session);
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
    const { session, deviceId } = data;
    this.server.emit('session:paused', session);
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
    const { session, deviceId } = data;
    this.server.emit('session:resumed', session);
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
    const { session, deviceId, addSeconds } = data;
    this.server.emit('session:extended', session);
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
    const { session, deviceId } = data;
    this.server.emit('session:stopped', session);
    this.emitDeviceCommand(
      deviceId,
      'STOP_SESSION',
      { sessionId: session.id },
      `stop-${session.id}`,
    );
  }

  @OnEvent('session.expired')
  broadcastSessionExpired(data: any) {
    const { session, deviceId, lockMode } = data;
    this.server.emit('session:expired', session);
    this.emitDeviceCommand(
      deviceId,
      'LOCK_SCREEN',
      { sessionId: session.id, lockMode },
      `lock-${session.id}`,
    );
  }

  @OnEvent('device.lock')
  broadcastDeviceLock(data: { deviceId: string; lockMode: string; reason: string }) {
    this.emitDeviceCommand(
      data.deviceId,
      'LOCK_SCREEN',
      { lockMode: data.lockMode, reason: data.reason },
      `manual-lock-${data.deviceId}-${Date.now()}`,
    );
    this.server.emit('device:status', { deviceId: data.deviceId, lockMode: data.lockMode });
  }

  @OnEvent('device.unlock')
  broadcastDeviceUnlock(data: { deviceId: string }) {
    this.emitDeviceCommand(
      data.deviceId,
      'UNLOCK_SCREEN',
      {},
      `manual-unlock-${data.deviceId}-${Date.now()}`,
    );
    this.server.emit('device:status', { deviceId: data.deviceId, lockMode: 'NORMAL' });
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
  broadcastDeviceApproved(data: any) {
    this.server.emit('device:approved', data);
  }

  broadcastDeviceStatus(deviceId: string, status: any) {
    this.server.emit('device:status', { deviceId, ...status });
  }
}
