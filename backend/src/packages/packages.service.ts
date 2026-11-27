import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { CreatePackageDto } from './dto/create-package.dto';
import { UpdatePackageDto } from './dto/update-package.dto';

@Injectable()
export class PackagesService {
  constructor(private prisma: PrismaService) {}

  async findAll(siteId: string) {
    return this.prisma.package.findMany({
      where: { siteId },
      orderBy: [{ isActive: 'desc' }, { sortOrder: 'asc' }],
    });
  }

  async create(dto: CreatePackageDto, siteId: string) {
    return this.prisma.package.create({
      data: { ...dto, siteId },
    });
  }

  async update(id: string, dto: UpdatePackageDto, siteId: string) {
    const pkg = await this.prisma.package.findFirst({ where: { id, siteId } });
    if (!pkg) throw new NotFoundException('Package not found');
    return this.prisma.package.update({ where: { id }, data: dto });
  }

  async remove(id: string, siteId: string) {
    const pkg = await this.prisma.package.findFirst({ where: { id, siteId } });
    if (!pkg) throw new NotFoundException('Package not found');
    return this.prisma.package.delete({ where: { id } });
  }

  async toggleActive(id: string, siteId: string) {
    const pkg = await this.prisma.package.findFirst({ where: { id, siteId } });
    if (!pkg) throw new NotFoundException('Package not found');
    return this.prisma.package.update({
      where: { id },
      data: { isActive: !pkg.isActive },
    });
  }
}
