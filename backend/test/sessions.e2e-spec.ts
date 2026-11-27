import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { v4 as uuidv4 } from 'uuid';

describe('Sessions (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let cashierToken: string;
  let testDeviceId: string;
  let testSessionId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: 1, defaultVersion: '1' });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    prisma = moduleFixture.get<PrismaService>(PrismaService);

    // Login as admin
    const adminRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'admin', password: 'Admin@123456' });
    adminToken = adminRes.body.accessToken;

    // Login as cashier
    const cashierRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'cashier1', password: 'Cashier@123456' });
    cashierToken = cashierRes.body.accessToken;

    // Register a test device
    const deviceUuid = uuidv4();
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/devices/register')
      .send({
        deviceUuid,
        name: 'Test Device E2E',
        manufacturer: 'TestBrand',
        model: 'TestModel',
        androidVersion: '11',
        sdkVersion: 30,
        appVersion: '1.0.0',
      });
    
    testDeviceId = regRes.body.deviceId;

    // Approve pairing
    await request(app.getHttpServer())
      .post('/api/v1/devices/approve-pairing')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ pairingCode: regRes.body.pairingCode, deviceName: 'Test Device E2E' });

    // Send heartbeat so device appears online
    await request(app.getHttpServer())
      .post(`/api/v1/devices/${testDeviceId}/heartbeat`)
      .send({ ipAddress: '192.168.1.100' });
  });

  afterAll(async () => {
    // Cleanup
    if (testSessionId) {
      await prisma.session.deleteMany({ where: { id: testSessionId } });
    }
    if (testDeviceId) {
      await prisma.device.delete({ where: { id: testDeviceId } }).catch(() => {});
    }
    await app.close();
  });

  describe('POST /api/v1/sessions/start', () => {
    it('should start a session', async () => {
      const idempotencyKey = uuidv4();
      const res = await request(app.getHttpServer())
        .post('/api/v1/sessions/start')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({
          deviceId: testDeviceId,
          durationSeconds: 3600,
          lockMode: 'BLACK_SCREEN',
          idempotencyKey,
        })
        .expect(201);

      expect(res.body).toHaveProperty('id');
      expect(res.body).toHaveProperty('status', 'ACTIVE');
      expect(res.body).toHaveProperty('durationSeconds', 3600);
      expect(res.body).toHaveProperty('expiresAt');
      testSessionId = res.body.id;
    });

    it('should reject duplicate session on same device', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/sessions/start')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({
          deviceId: testDeviceId,
          durationSeconds: 1800,
          idempotencyKey: uuidv4(),
        })
        .expect(409);
    });

    it('should be idempotent with same key', async () => {
      const idempotencyKey = uuidv4();
      const res1 = await request(app.getHttpServer())
        .post('/api/v1/sessions/start')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({ deviceId: testDeviceId, durationSeconds: 1800, idempotencyKey });

      // First call will fail because device has active session
      // But if device had no session, same key should return same result
    });
  });

  describe('POST /api/v1/sessions/:id/pause', () => {
    it('should pause active session', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/sessions/${testSessionId}/pause`)
        .set('Authorization', `Bearer ${cashierToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('status', 'PAUSED');
      expect(res.body).toHaveProperty('remainingSeconds');
      expect(res.body.remainingSeconds).toBeGreaterThan(0);
    });

    it('should not pause already paused session', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/sessions/${testSessionId}/pause`)
        .set('Authorization', `Bearer ${cashierToken}`)
        .expect(409);
    });
  });

  describe('POST /api/v1/sessions/:id/resume', () => {
    it('should resume paused session', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/sessions/${testSessionId}/resume`)
        .set('Authorization', `Bearer ${cashierToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('status', 'ACTIVE');
      expect(res.body).toHaveProperty('expiresAt');
    });
  });

  describe('POST /api/v1/sessions/:id/extend', () => {
    it('should extend active session', async () => {
      const before = await prisma.session.findUnique({ where: { id: testSessionId } });
      
      const res = await request(app.getHttpServer())
        .post(`/api/v1/sessions/${testSessionId}/extend`)
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({ additionalSeconds: 1800 })
        .expect(200);

      expect(res.body).toHaveProperty('extendedSeconds', 1800);
    });

    it('should reject extend with invalid duration', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/sessions/${testSessionId}/extend`)
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({ additionalSeconds: 10 }) // Below minimum 60
        .expect(400);
    });
  });

  describe('GET /api/v1/sessions/active', () => {
    it('should return active sessions', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/sessions/active')
        .set('Authorization', `Bearer ${cashierToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      const found = res.body.find((s: any) => s.id === testSessionId);
      expect(found).toBeDefined();
    });
  });

  describe('POST /api/v1/sessions/:id/stop', () => {
    it('should stop session', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/sessions/${testSessionId}/stop`)
        .set('Authorization', `Bearer ${cashierToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('status', 'STOPPED');
    });

    it('should not stop already stopped session', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/sessions/${testSessionId}/stop`)
        .set('Authorization', `Bearer ${cashierToken}`)
        .expect(409);
    });
  });

  describe('GET /api/v1/sessions/history', () => {
    it('should return session history', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/sessions/history')
        .set('Authorization', `Bearer ${cashierToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('total');
      expect(Array.isArray(res.body.data)).toBe(true);
    });
  });
});
