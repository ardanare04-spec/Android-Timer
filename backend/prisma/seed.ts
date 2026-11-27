import { PrismaClient, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create default site
  const site = await prisma.site.upsert({
    where: { code: 'MAIN' },
    update: {},
    create: {
      name: 'Main Branch',
      code: 'MAIN',
      address: 'Main Location',
      isActive: true,
    },
  });
  console.log(`✅ Site created: ${site.name} (${site.id})`);

  // Create admin user
  const adminPasswordHash = await argon2.hash('Admin@123456', {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      siteId: site.id,
      username: 'admin',
      email: 'admin@billingtimer.local',
      passwordHash: adminPasswordHash,
      role: UserRole.ADMIN,
      fullName: 'System Administrator',
      isActive: true,
    },
  });
  console.log(`✅ Admin user created: ${admin.username}`);

  // Create cashier user
  const cashierPasswordHash = await argon2.hash('Cashier@123456', {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  const cashier = await prisma.user.upsert({
    where: { username: 'cashier1' },
    update: {},
    create: {
      siteId: site.id,
      username: 'cashier1',
      email: 'cashier1@billingtimer.local',
      passwordHash: cashierPasswordHash,
      role: UserRole.CASHIER,
      fullName: 'Kasir 1',
      isActive: true,
    },
  });
  console.log(`✅ Cashier user created: ${cashier.username}`);

  // Create default packages
  const packages = [
    { name: '30 Menit', durationSeconds: 1800, sortOrder: 1 },
    { name: '1 Jam', durationSeconds: 3600, sortOrder: 2 },
    { name: '2 Jam', durationSeconds: 7200, sortOrder: 3 },
    { name: '3 Jam', durationSeconds: 10800, sortOrder: 4 },
    { name: '5 Jam', durationSeconds: 18000, sortOrder: 5 },
  ];

  for (const pkg of packages) {
    await prisma.package.upsert({
      where: {
        id: `00000000-0000-0000-0000-${String(pkg.sortOrder).padStart(12, '0')}`,
      },
      update: {},
      create: {
        id: `00000000-0000-0000-0000-${String(pkg.sortOrder).padStart(12, '0')}`,
        siteId: site.id,
        ...pkg,
        isActive: true,
      },
    });
    console.log(`✅ Package created: ${pkg.name}`);
  }

  // System settings
  await prisma.systemSettings.upsert({
    where: { siteId_key: { siteId: site.id, key: 'heartbeat_interval' } },
    update: {},
    create: {
      siteId: site.id,
      key: 'heartbeat_interval',
      value: 30,
      description: 'Heartbeat interval in seconds',
    },
  });

  await prisma.systemSettings.upsert({
    where: { siteId_key: { siteId: site.id, key: 'offline_threshold' } },
    update: {},
    create: {
      siteId: site.id,
      key: 'offline_threshold',
      value: 90,
      description: 'Seconds before device marked offline',
    },
  });

  console.log('🎉 Seeding complete!');
  console.log('');
  console.log('Default credentials:');
  console.log('  Admin   - username: admin    / password: Admin@123456');
  console.log('  Cashier - username: cashier1 / password: Cashier@123456');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
