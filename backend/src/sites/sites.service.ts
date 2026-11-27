import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { User, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { CreateSiteDto, UpdateSiteDto } from './dto/create-site.dto';

@Injectable()
export class SitesService {
  constructor(private prisma: PrismaService) {}

  findAll(user: User) {
    const where = user.role === UserRole.SUPER_ADMIN ? {} : { id: user.siteId };
    return this.prisma.site.findMany({
      where,
      include: {
        _count: {
          select: { devices: true, users: true, sessions: true },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: string, user: User) {
    if (user.role !== UserRole.SUPER_ADMIN && id !== user.siteId) {
      throw new ForbiddenException('Access denied to another tenant site');
    }
    const site = await this.prisma.site.findUnique({
      where: { id },
      include: {
        _count: {
          select: { devices: true, users: true, sessions: true },
        },
      },
    });
    if (!site) throw new NotFoundException('Site not found');
    return site;
  }

  async createTenant(dto: CreateSiteDto) {
    const existingCode = await this.prisma.site.findUnique({ where: { code: dto.code } });
    if (existingCode) throw new ConflictException(`Site code ${dto.code} already exists`);

    const existingUser = await this.prisma.user.findFirst({
      where: { OR: [{ username: dto.adminUsername }, { email: dto.adminEmail }] },
    });
    if (existingUser) throw new ConflictException('Admin username or email already exists');

    const passwordHash = await argon2.hash(dto.adminPassword, { type: argon2.argon2id });

    return this.prisma.$transaction(async (tx) => {
      const site = await tx.site.create({
        data: {
          name: dto.name,
          code: dto.code,
          address: dto.address,
          phone: dto.phone,
          isActive: true,
        },
      });

      const admin = await tx.user.create({
        data: {
          siteId: site.id,
          username: dto.adminUsername,
          email: dto.adminEmail,
          fullName: dto.adminFullName,
          passwordHash,
          role: UserRole.ADMIN,
          isActive: true,
        },
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          role: true,
        },
      });

      // Default packages for the new tenant
      await tx.package.createMany({
        data: [
          { siteId: site.id, name: '30 Menit', durationSeconds: 1800, sortOrder: 1, isActive: true },
          { siteId: site.id, name: '1 Jam', durationSeconds: 3600, sortOrder: 2, isActive: true },
          { siteId: site.id, name: '2 Jam', durationSeconds: 7200, sortOrder: 3, isActive: true },
        ],
      });

      return { site, admin };
    });
  }

  async update(id: string, dto: UpdateSiteDto, user: User) {
    await this.findOne(id, user);
    return this.prisma.site.update({ where: { id }, data: dto });
  }

  async toggleActive(id: string) {
    const site = await this.prisma.site.findUnique({ where: { id } });
    if (!site) throw new NotFoundException('Site not found');
    return this.prisma.site.update({
      where: { id },
      data: { isActive: !site.isActive },
    });
  }
}
