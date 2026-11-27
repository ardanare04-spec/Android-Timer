import { Test, TestingModule } from '@nestjs/testing';
import { CloudSyncService } from './cloud-sync.service';
import { PrismaService } from '../common/prisma/prisma.service';

describe('CloudSyncService (Unit)', () => {
  let service: CloudSyncService;
  let prisma: any;

  beforeEach(async () => {
    delete process.env.CLOUD_SYNC_ENABLED;
    delete process.env.CLOUD_ENDPOINT_URL;

    prisma = {
      site: { findMany: jest.fn().mockResolvedValue([]) },
      device: { findMany: jest.fn().mockResolvedValue([]) },
      cloudSyncState: {
        count: jest.fn().mockResolvedValue(0),
        upsert: jest.fn().mockResolvedValue({}),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CloudSyncService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<CloudSyncService>(CloudSyncService);
  });

  it('should be disabled by default so local server has zero cloud dependency', async () => {
    expect(service.isEnabled()).toBe(false);
    const res = await service.syncPendingStates('site-1');
    expect(res).toEqual({ processed: 0, synced: 0, failed: 0 });
  });

  it('should compute deterministic SHA-256 checksums', () => {
    const a = service.computeChecksum([{ id: '1', name: 'TV-1' }]);
    const b = service.computeChecksum([{ id: '1', name: 'TV-1' }]);
    expect(a).toBe(b);
    expect(a).toHaveLength(64);
  });

  it('should return status summary from cloud_sync_state', async () => {
    prisma.cloudSyncState.count
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(1);

    const status = await service.getStatus('site-1');
    expect(status.pendingCount).toBe(2);
    expect(status.syncedCount).toBe(5);
    expect(status.errorCount).toBe(1);
    expect(status.enabled).toBe(false);
  });
});
