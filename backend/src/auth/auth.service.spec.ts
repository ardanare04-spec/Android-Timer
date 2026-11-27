import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaService } from '../common/prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { UserRole } from '@prisma/client';
import { UnauthorizedException } from '@nestjs/common';

describe('AuthService (Unit)', () => {
  let service: AuthService;
  let prisma: any;
  let jwtService: any;

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      refreshToken: {
        create: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };

    jwtService = {
      sign: jest.fn().mockReturnValue('mock-jwt-token'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should validate user with argon2id password hash', async () => {
    const hash = await argon2.hash('Secret123!', { type: argon2.argon2id });
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      username: 'admin',
      passwordHash: hash,
      isActive: true,
      role: UserRole.ADMIN,
      site: { isActive: true },
    });

    const user = await service.validateUser('admin', 'Secret123!');
    expect(user).not.toBeNull();
    expect(user?.username).toBe('admin');

    const bad = await service.validateUser('admin', 'WrongPass');
    expect(bad).toBeNull();
  });

  it('should issue access and refresh tokens on login', async () => {
    prisma.refreshToken.create.mockResolvedValue({});
    prisma.user.update.mockResolvedValue({});

    const tokens = await service.login({
      id: 'u1',
      username: 'admin',
      role: UserRole.ADMIN,
      siteId: 'site-1',
    } as any);

    expect(tokens.accessToken).toBe('mock-jwt-token');
    expect(tokens.refreshToken).toBeDefined();
    expect(prisma.refreshToken.create).toHaveBeenCalled();
  });

  it('should rotate refresh token and revoke old one', async () => {
    const rawToken = 'valid-refresh-uuid';
    const tokenHash = await argon2.hash(rawToken, { type: argon2.argon2id });

    prisma.refreshToken.findMany.mockResolvedValue([
      {
        id: 'rt-1',
        tokenHash,
        isRevoked: false,
        user: { id: 'u1', username: 'admin', role: UserRole.ADMIN, siteId: 'site-1', isActive: true },
      },
    ]);
    prisma.refreshToken.update.mockResolvedValue({});
    prisma.refreshToken.create.mockResolvedValue({});
    prisma.user.update.mockResolvedValue({});

    const rotated = await service.refreshTokens(rawToken);
    expect(rotated.accessToken).toBe('mock-jwt-token');
    expect(prisma.refreshToken.update).toHaveBeenCalledWith({
      where: { id: 'rt-1' },
      data: expect.objectContaining({ isRevoked: true }),
    });
  });

  it('should reject invalid refresh token', async () => {
    prisma.refreshToken.findMany.mockResolvedValue([]);
    await expect(service.refreshTokens('non-existent')).rejects.toThrow(UnauthorizedException);
  });
});
