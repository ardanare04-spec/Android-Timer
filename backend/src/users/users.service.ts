import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import * as argon2 from 'argon2';
import { CreateUserDto } from './dto/create-user.dto';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async findAll(siteId: string) {
    return this.prisma.user.findMany({
      where: { siteId },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        fullName: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
      orderBy: { username: 'asc' },
    });
  }

  async create(dto: CreateUserDto, siteId: string) {
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ username: dto.username }, { email: dto.email }] },
    });
    if (existing) throw new ConflictException('Username or email already exists');

    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });
    return this.prisma.user.create({
      data: {
        username: dto.username,
        email: dto.email,
        role: dto.role,
        fullName: dto.fullName,
        siteId,
        passwordHash,
      },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        fullName: true,
        isActive: true,
      },
    });
  }

  async toggleActive(id: string, siteId: string) {
    const user = await this.prisma.user.findFirst({ where: { id, siteId } });
    if (!user) throw new NotFoundException('User not found');
    return this.prisma.user.update({
      where: { id },
      data: { isActive: !user.isActive },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        fullName: true,
        isActive: true,
      },
    });
  }
}
