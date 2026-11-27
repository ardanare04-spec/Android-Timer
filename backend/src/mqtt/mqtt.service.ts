import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../common/prisma/prisma.service';
import * as mqtt from 'mqtt';
import { v4 as uuidv4 } from 'uuid';

export interface MqttCommand {
  commandId: string;
  commandType: string;
  payload: Record<string, any>;
  issuedAt: string;
  expiresAt: string;
  idempotencyKey: string;
}

@Injectable()
export class MqttService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MqttService.name);
  private client: mqtt.MqttClient | null = null;
  private isConnected = false;

  constructor(
    private eventEmitter: EventEmitter2,
    private prisma: PrismaService,
  ) {}

  async onModuleInit() {
    await this.connect();
  }

  async onModuleDestroy() {
    if (this.client) {
      this.client.end();
    }
  }

  private async connect() {
    const brokerUrl = process.env.MQTT_BROKER_URL ?? 'mqtt://localhost:1883';
    const clientId = `${process.env.MQTT_CLIENT_ID ?? 'billing-server'}-${uuidv4().substring(0, 8)}`;

    this.logger.log(`Connecting to MQTT broker: ${brokerUrl}`);

    this.client = mqtt.connect(brokerUrl, {
      clientId,
      username: process.env.MQTT_USERNAME,
      password: process.env.MQTT_PASSWORD,
      clean: true,
      reconnectPeriod: 5000,
      connectTimeout: 30000,
      keepalive: 60,
    });

    this.client.on('connect', () => {
      this.isConnected = true;
      this.logger.log('MQTT connected');
      this.subscribeToDeviceTopics();
      this.eventEmitter.emit('mqtt.connected');
    });

    this.client.on('reconnect', () => {
      this.logger.warn('MQTT reconnecting...');
    });

    this.client.on('disconnect', () => {
      this.isConnected = false;
      this.logger.warn('MQTT disconnected');
      this.eventEmitter.emit('mqtt.disconnected');
    });

    this.client.on('error', (err) => {
      this.logger.error(`MQTT error: ${err.message}`);
    });

    this.client.on('message', (topic, message) => {
      this.handleMessage(topic, message);
    });
  }

  private subscribeToDeviceTopics() {
    if (!this.client) return;
    // Subscribe to all device topics using wildcard
    const topics = [
      'billing/+/devices/+/ack',
      'billing/+/devices/+/events',
      'billing/+/devices/+/heartbeat',
      'billing/+/devices/+/status',
    ];
    topics.forEach((topic) => {
      this.client!.subscribe(topic, { qos: 1 }, (err) => {
        if (err) this.logger.error(`Subscribe failed for ${topic}: ${err}`);
        else this.logger.log(`Subscribed: ${topic}`);
      });
    });
  }

  private handleMessage(topic: string, messageBuffer: Buffer) {
    try {
      const message = JSON.parse(messageBuffer.toString());
      const parts = topic.split('/');
      // billing/{site_id}/devices/{device_id}/{type}
      if (parts.length === 5 && parts[0] === 'billing' && parts[2] === 'devices') {
        const siteId = parts[1];
        const deviceId = parts[3];
        const type = parts[4];
        this.eventEmitter.emit(`mqtt.device.${type}`, { siteId, deviceId, message, topic });
      }
    } catch (err) {
      this.logger.error(`Failed to parse MQTT message on ${topic}: ${err}`);
    }
  }

  // ---------------------------------------------------------
  // Publish command to Android device & persist to commands table
  // ---------------------------------------------------------
  async publishCommand(
    siteId: string,
    deviceId: string,
    commandType: string,
    payload: Record<string, any>,
    idempotencyKey?: string,
    sessionId?: string,
  ): Promise<MqttCommand> {
    const key = idempotencyKey ?? uuidv4();
    const commandId = uuidv4();
    const issuedAt = new Date();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    const command: MqttCommand = {
      commandId,
      commandType,
      payload,
      issuedAt: issuedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      idempotencyKey: key,
    };

    // Persist command for tracking and deduplication
    try {
      await this.prisma.command.upsert({
        where: { idempotencyKey: key },
        create: {
          id: commandId,
          siteId,
          deviceId,
          sessionId: sessionId ?? null,
          commandType: commandType as any,
          status: this.isConnected ? 'SENT' : 'PENDING',
          idempotencyKey: key,
          payload,
          sentAt: this.isConnected ? issuedAt : null,
          expiresAt,
        },
        update: {},
      });
    } catch (err) {
      this.logger.warn(`Failed to persist command ${commandType}: ${err}`);
    }

    if (!this.client || !this.isConnected) {
      this.logger.warn('MQTT not connected — command saved as PENDING');
      return command;
    }

    const topic = `billing/${siteId}/devices/${deviceId}/commands`;
    this.client.publish(topic, JSON.stringify(command), { qos: 1, retain: false }, (err) => {
      if (err) {
        this.logger.error(`Failed to publish command ${commandType} to ${deviceId}: ${err}`);
      } else {
        this.logger.log(`Command sent: ${commandType} -> ${deviceId}`);
      }
    });

    return command;
  }

  // ---------------------------------------------------------
  // Push session data to Android
  // ---------------------------------------------------------
  publishSessionUpdate(siteId: string, deviceId: string, sessionData: Record<string, any>) {
    const topic = `billing/${siteId}/devices/${deviceId}/session`;
    if (this.client && this.isConnected) {
      this.client.publish(topic, JSON.stringify(sessionData), { qos: 1, retain: false });
    }
  }

  // ---------------------------------------------------------
  // Push config update to Android
  // ---------------------------------------------------------
  publishConfigUpdate(siteId: string, deviceId: string, config: Record<string, any>) {
    const topic = `billing/${siteId}/devices/${deviceId}/config`;
    if (this.client && this.isConnected) {
      this.client.publish(topic, JSON.stringify(config), { qos: 1, retain: false });
    }
  }

  get connected(): boolean {
    return this.isConnected;
  }

  // ---------------------------------------------------------
  // Event listeners for session lifecycle
  // ---------------------------------------------------------
  @OnEvent('session.started')
  onSessionStarted(data: { session: any; deviceId: string; siteId: string }) {
    const { session, deviceId, siteId } = data;
    this.publishCommand(siteId, deviceId, 'START_SESSION', {
      sessionId: session.id,
      startedAt: session.startedAt,
      expiresAt: session.expiresAt,
      durationSeconds: session.durationSeconds,
      lockMode: session.lockMode,
    }, `start-${session.id}`);
    this.publishSessionUpdate(siteId, deviceId, { session });
  }

  @OnEvent('session.paused')
  onSessionPaused(data: { session: any; deviceId: string; siteId: string }) {
    const { session, deviceId, siteId } = data;
    this.publishCommand(siteId, deviceId, 'PAUSE_SESSION', {
      sessionId: session.id,
      remainingSeconds: session.remainingSeconds,
    }, `pause-${session.id}-${session.pausedAt}`);
  }

  @OnEvent('session.resumed')
  onSessionResumed(data: { session: any; deviceId: string; siteId: string }) {
    const { session, deviceId, siteId } = data;
    this.publishCommand(siteId, deviceId, 'RESUME_SESSION', {
      sessionId: session.id,
      expiresAt: session.expiresAt,
    }, `resume-${session.id}-${session.resumedAt}`);
  }

  @OnEvent('session.extended')
  onSessionExtended(data: { session: any; deviceId: string; siteId: string; addSeconds: number }) {
    const { session, deviceId, siteId } = data;
    this.publishCommand(siteId, deviceId, 'EXTEND_SESSION', {
      sessionId: session.id,
      expiresAt: session.expiresAt,
      additionalSeconds: data.addSeconds,
    }, `extend-${session.id}-${Date.now()}`);
  }

  @OnEvent('session.stopped')
  onSessionStopped(data: { session: any; deviceId: string; siteId: string }) {
    const { session, deviceId, siteId } = data;
    this.publishCommand(siteId, deviceId, 'STOP_SESSION', {
      sessionId: session.id,
    }, `stop-${session.id}`);
  }

  @OnEvent('session.expired')
  onSessionExpired(data: { session: any; deviceId: string; siteId: string; lockMode: string }) {
    const { session, deviceId, siteId, lockMode } = data;
    this.publishCommand(siteId, deviceId, 'LOCK_SCREEN', {
      sessionId: session.id,
      lockMode,
    }, `lock-${session.id}`, session.id);
  }

  @OnEvent('device.lock')
  onDeviceLock(data: { deviceId: string; siteId: string; lockMode: string; reason: string }) {
    this.publishCommand(data.siteId, data.deviceId, 'LOCK_SCREEN', {
      lockMode: data.lockMode,
      reason: data.reason,
    }, `manual-lock-${data.deviceId}-${Date.now()}`);
  }

  @OnEvent('device.unlock')
  onDeviceUnlock(data: { deviceId: string; siteId: string }) {
    this.publishCommand(data.siteId, data.deviceId, 'UNLOCK_SCREEN', {}, `manual-unlock-${data.deviceId}-${Date.now()}`);
  }

  @OnEvent('device.lock_mode_changed')
  onDeviceLockModeChanged(data: { deviceId: string; siteId: string; lockMode: string }) {
    this.publishCommand(data.siteId, data.deviceId, 'SET_LOCK_MODE', {
      lockMode: data.lockMode,
    }, `lock-mode-${data.deviceId}-${Date.now()}`);
  }

  // ---------------------------------------------------------
  // Incoming MQTT Handlers (ACK, Heartbeat, Events)
  // ---------------------------------------------------------
  @OnEvent('mqtt.device.ack')
  async onDeviceAck(data: { siteId: string; deviceId: string; message: any }) {
    const { deviceId, message } = data;
    const { commandId, idempotencyKey, status, errorMessage } = message;
    if (!commandId && !idempotencyKey) return;

    try {
      const where = commandId ? { id: commandId } : { idempotencyKey };
      const updateData: any = {};
      if (status === 'RECEIVED' || status === 'ACKNOWLEDGED') {
        updateData.status = 'ACKNOWLEDGED';
        updateData.acknowledgedAt = new Date();
      } else if (status === 'EXECUTED') {
        updateData.status = 'EXECUTED';
        updateData.executedAt = new Date();
      } else if (status === 'FAILED') {
        updateData.status = 'FAILED';
        updateData.failedAt = new Date();
        updateData.errorMessage = errorMessage ?? 'Unknown execution error';
      }

      if (Object.keys(updateData).length > 0) {
        await this.prisma.command.updateMany({ where, data: updateData });
      }
    } catch (err) {
      this.logger.warn(`Failed to process ACK for device ${deviceId}: ${err}`);
    }
  }

  @OnEvent('mqtt.device.heartbeat')
  async onDeviceHeartbeat(data: { siteId: string; deviceId: string; message: any }) {
    const { deviceId, message } = data;
    try {
      await this.prisma.device.update({
        where: { id: deviceId },
        data: {
          isOnline: true,
          lastSeenAt: new Date(),
          ipAddress: message?.ipAddress ?? undefined,
          foregroundServiceActive: message?.foregroundServiceActive ?? undefined,
        },
      });
    } catch (err) {
      this.logger.warn(`Failed to process MQTT heartbeat for ${deviceId}: ${err}`);
    }
  }

  @OnEvent('mqtt.device.events')
  async onDeviceEvent(data: { siteId: string; deviceId: string; message: any }) {
    const { deviceId, message } = data;
    if (!message?.eventType) return;
    try {
      await this.prisma.deviceEvent.create({
        data: {
          deviceId,
          eventType: message.eventType,
          payload: message.payload ?? {},
        },
      });
    } catch (err) {
      this.logger.warn(`Failed to record MQTT event for ${deviceId}: ${err}`);
    }
  }
}
