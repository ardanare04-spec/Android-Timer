import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../common/prisma/prisma.service';
import * as crypto from 'crypto';

export interface CloudSyncSummary {
  enabled: boolean;
  endpointConfigured: boolean;
  lastRunAt: string | null;
  pendingCount: number;
  syncedCount: number;
  errorCount: number;
}

@Injectable()
export class CloudSyncService {
  private readonly logger = new Logger(CloudSyncService.name);
  private lastRunAt: Date | null = null;

  constructor(private prisma: PrismaService) {}

  isEnabled(): boolean {
    return process.env.CLOUD_SYNC_ENABLED === 'true' && !!process.env.CLOUD_ENDPOINT_URL;
  }

  computeChecksum(data: unknown): string {
    return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
  }

  /**
   * Periodic outbound sync from Local Server to Cloud VPS.
   * Never blocks local operations if Cloud is disabled or unreachable.
   */
  @Cron('0 */5 * * * *')
  async scheduledSync(): Promise<void> {
    if (!this.isEnabled()) return;
    await this.syncPendingStates();
  }

  async syncPendingStates(siteId?: string): Promise<{ processed: number; synced: number; failed: number }> {
    this.lastRunAt = new Date();
    if (!this.isEnabled()) {
      return { processed: 0, synced: 0, failed: 0 };
    }

    const endpoint = process.env.CLOUD_ENDPOINT_URL!;
    if (process.env.NODE_ENV === 'production' && !endpoint.startsWith('https://')) {
      this.logger.error('Cloud sync aborted: CLOUD_ENDPOINT_URL must use https:// in production');
      return { processed: 0, synced: 0, failed: 0 };
    }

    // Stage recent completed sessions and devices into cloud_sync_state
    const sites = await this.prisma.site.findMany({
      where: siteId ? { id: siteId } : { isActive: true },
    });

    let processed = 0;
    let synced = 0;
    let failed = 0;

    for (const site of sites) {
      const devices = await this.prisma.device.findMany({
        where: { siteId: site.id },
        select: {
          id: true,
          name: true,
          status: true,
          isOnline: true,
          lastSeenAt: true,
          androidVersion: true,
          manufacturer: true,
          model: true,
        },
      });

      const checksum = this.computeChecksum(devices);
      processed++;

      try {
        const res = await fetch(`${endpoint.replace(/\/$/, '')}/api/v1/cloud/ingest`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Cloud-Site-Code': site.code,
            Authorization: `Bearer ${process.env.CLOUD_API_KEY ?? ''}`,
          },
          body: JSON.stringify({
            siteId: site.id,
            siteCode: site.code,
            checksum,
            syncedAt: new Date().toISOString(),
            devices,
          }),
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        await this.prisma.cloudSyncState.upsert({
          where: {
            siteId_resource_resourceId: {
              siteId: site.id,
              resource: 'devices_snapshot',
              resourceId: site.id,
            },
          },
          create: {
            siteId: site.id,
            resource: 'devices_snapshot',
            resourceId: site.id,
            syncStatus: 'SYNCED',
            localChecksum: checksum,
            cloudChecksum: checksum,
            lastSyncedAt: new Date(),
          },
          update: {
            syncStatus: 'SYNCED',
            localChecksum: checksum,
            cloudChecksum: checksum,
            lastSyncedAt: new Date(),
            syncError: null,
          },
        });
        synced++;
      } catch (err: any) {
        failed++;
        await this.prisma.cloudSyncState.upsert({
          where: {
            siteId_resource_resourceId: {
              siteId: site.id,
              resource: 'devices_snapshot',
              resourceId: site.id,
            },
          },
          create: {
            siteId: site.id,
            resource: 'devices_snapshot',
            resourceId: site.id,
            syncStatus: 'ERROR',
            localChecksum: checksum,
            syncError: err?.message ?? 'Sync failed',
          },
          update: {
            syncStatus: 'ERROR',
            localChecksum: checksum,
            syncError: err?.message ?? 'Sync failed',
          },
        });
      }
    }

    return { processed, synced, failed };
  }

  async getStatus(siteId: string): Promise<CloudSyncSummary> {
    const [pendingCount, syncedCount, errorCount] = await Promise.all([
      this.prisma.cloudSyncState.count({ where: { siteId, syncStatus: 'PENDING' } }),
      this.prisma.cloudSyncState.count({ where: { siteId, syncStatus: 'SYNCED' } }),
      this.prisma.cloudSyncState.count({ where: { siteId, syncStatus: 'ERROR' } }),
    ]);

    return {
      enabled: this.isEnabled(),
      endpointConfigured: !!process.env.CLOUD_ENDPOINT_URL,
      lastRunAt: this.lastRunAt ? this.lastRunAt.toISOString() : null,
      pendingCount,
      syncedCount,
      errorCount,
    };
  }
}
