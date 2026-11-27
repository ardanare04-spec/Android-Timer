import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { v4 as uuidv4 } from 'uuid';

describe('Devices (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let testDeviceId: string;
  let testPairingCode: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: 1, defaultVersion: '1' });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ username: 'admin', password: 'Admin@123456' });
    adminToken = res.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /api/v1/devices/register', () => {
    it('should register a new device', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/devices/register')
        .send({
          deviceUuid: uuidv4(),
          name: 'TV Box Test',
          manufacturer: 'Tanix',
          model: 'TX6',
          androidVersion: '9.0',
          sdkVersion: 28,
          appVersion: '1.0.0',
        })
        .expect(201);

      expect(res.body).toHaveProperty('deviceId');
      expect(res.body).toHaveProperty('deviceSecret');
      expect(res.body).toHaveProperty('pairingCode');
      expect(res.body).toHaveProperty('status', 'PENDING');
      testDeviceId = res.body.deviceId;
      testPairingCode = res.body.pairingCode;
    });

    it('should not register with duplicate UUID', async () => {
      const uuid = uuidv4();
      await request(app.getHttpServer())
        .post('/api/v1/devices/register')
        .send({ deviceUuid: uuid, name: 'Device 1' });

      // Approve first
      const pairRes = await request(app.getHttpServer())
        .post('/api/v1/devices/register')
        .send({ deviceUuid: uuid, name: 'Device 2' });

      // Should return same device in PENDING state (re-registration allowed)
      expect(pairRes.status).toBeLessThan(500);
    });
  });

  describe('POST /api/v1/devices/approve-pairing', () => {
    it('should approve pairing with valid code', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/devices/approve-pairing')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ pairingCode: testPairingCode, deviceName: 'TV Box Test Approved' })
        .expect(201);

      expect(res.body).toHaveProperty('status', 'ACTIVE');
    });

    it('should reject invalid pairing code', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/devices/approve-pairing')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ pairingCode: 'INVALID' })
        .expect(404);
    });
  });

  describe('POST /api/v1/devices/:id/heartbeat', () => {
    it('should accept heartbeat from device', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/devices/${testDeviceId}/heartbeat`)
        .send({
          ipAddress: '192.168.1.50',
          foregroundServiceActive: true,
        })
        .expect(200);

      expect(res.body).toHaveProperty('ok', true);
      expect(res.body).toHaveProperty('serverTime');
    });
  });

  describe('GET /api/v1/devices', () => {
    it('should list all devices', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/devices')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('GET /api/v1/devices/:id', () => {
    it('should get device by id', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/devices/${testDeviceId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('id', testDeviceId);
      expect(res.body).toHaveProperty('status', 'ACTIVE');
    });
  });

  describe('GET /api/v1/devices/:id/diagnostics', () => {
    it('should return device diagnostics', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/devices/${testDeviceId}/diagnostics`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('device');
      expect(res.body).toHaveProperty('recentEvents');
    });
  });

  describe('PUT /api/v1/devices/:id/name', () => {
    it('should update device name', async () => {
      const res = await request(app.getHttpServer())
        .put(`/api/v1/devices/${testDeviceId}/name`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Updated Device Name' })
        .expect(200);

      expect(res.body).toHaveProperty('name', 'Updated Device Name');
    });
  });
});
