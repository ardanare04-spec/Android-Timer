import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      log: [
        { level: 'query', emit: 'event' },
        { level: 'info', emit: 'stdout' },
        { level: 'warn', emit: 'stdout' },
        { level: 'error', emit: 'stdout' },
      ],
    });
  }

  async onModuleInit() {
    await this.$connect();
    this.logger.log('Database connected successfully');
    await this.ensureInitialSeed();
  }

  private async ensureInitialSeed() {
    if (process.env.NODE_ENV === 'test') return;
    try {
      const siteCount = await this.site.count();
      if (siteCount > 0) return;

      this.logger.log('Empty database detected — auto-seeding initial site, users, and packages...');
      const site = await this.site.create({
        data: { name: 'Main Branch', code: 'MAIN', address: 'Main Location', isActive: true },
      });

      const [adminHash, cashierHash] = await Promise.all([
        argon2.hash('Admin@123456', { type: argon2.argon2id }),
        argon2.hash('Cashier@123456', { type: argon2.argon2id }),
      ]);

      await this.user.createMany({
        data: [
          {
            siteId: site.id,
            username: 'admin',
            email: 'admin@billingtimer.local',
            passwordHash: adminHash,
            role: UserRole.SUPER_ADMIN,
            fullName: 'Platform Super Admin',
            isActive: true,
          },
          {
            siteId: site.id,
            username: 'cashier1',
            email: 'cashier1@billingtimer.local',
            passwordHash: cashierHash,
            role: UserRole.CASHIER,
            fullName: 'Kasir 1',
            isActive: true,
          },
        ],
      });

      await this.package.createMany({
        data: [
          { siteId: site.id, name: '30 Menit', durationSeconds: 1800, sortOrder: 1, isActive: true },
          { siteId: site.id, name: '1 Jam', durationSeconds: 3600, sortOrder: 2, isActive: true },
          { siteId: site.id, name: '2 Jam', durationSeconds: 7200, sortOrder: 3, isActive: true },
          { siteId: site.id, name: '3 Jam', durationSeconds: 10800, sortOrder: 4, isActive: true },
          { siteId: site.id, name: '5 Jam', durationSeconds: 18000, sortOrder: 5, isActive: true },
        ],
      });

      this.logger.log('Auto-seed complete! Default login: admin / Admin@123456');
    } catch (err) {
      this.logger.warn(`Auto-seed skipped or failed: ${err}`);
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
    this.logger.log('Database disconnected');
  }

  async cleanDatabase() {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('cleanDatabase is not allowed in production');
    }
    const tablenames = await this.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename FROM pg_tables WHERE schemaname='public'
    `;
    for (const { tablename } of tablenames) {
      if (tablename !== '_prisma_migrations') {
        await this.$executeRawUnsafe(`TRUNCATE TABLE "public"."${tablename}" CASCADE;`);
      }
    }
  }
}
