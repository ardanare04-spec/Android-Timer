import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../common/prisma/prisma.service';
import * as argon2 from 'argon2';
import { v4 as uuidv4 } from 'uuid';
import { User } from '@prisma/client';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface JwtPayload {
  sub: string;
  username: string;
  role: string;
  siteId: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async validateUser(username: string, password: string): Promise<User | null> {
    const user = await this.prisma.user.findUnique({
      where: { username },
      include: { site: true },
    });

    if (!user || !user.isActive || !user.site?.isActive) return null;

    try {
      const valid = await argon2.verify(user.passwordHash, password);
      if (!valid) return null;
      return user;
    } catch {
      return null;
    }
  }

  async login(user: User): Promise<TokenPair> {
    const payload: JwtPayload = {
      sub: user.id,
      username: user.username,
      role: user.role,
      siteId: user.siteId,
    };

    const accessToken = this.jwtService.sign(payload, {
      secret: process.env.JWT_SECRET,
      expiresIn: process.env.JWT_EXPIRY ?? '15m',
    });

    const refreshToken = uuidv4();
    const refreshTokenHash = await argon2.hash(refreshToken, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    const expiryDays = 7;
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: refreshTokenHash,
        expiresAt: new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000),
      },
    });

    // Update last login
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    this.logger.log(`User logged in: ${user.username} (${user.role})`);

    return {
      accessToken,
      refreshToken,
      expiresIn: 15 * 60, // 15 minutes in seconds
    };
  }

  async refreshTokens(refreshToken: string): Promise<TokenPair> {
    // Find all non-revoked tokens and verify
    const tokens = await this.prisma.refreshToken.findMany({
      where: {
        isRevoked: false,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });

    let matchedToken = null;
    let matchedUser = null;

    for (const token of tokens) {
      try {
        const isValid = await argon2.verify(token.tokenHash, refreshToken);
        if (isValid) {
          matchedToken = token;
          matchedUser = token.user;
          break;
        }
      } catch {
        // Continue
      }
    }

    if (!matchedToken || !matchedUser) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (!matchedUser.isActive) {
      throw new UnauthorizedException('User account is inactive');
    }

    // Revoke old token (rotation)
    await this.prisma.refreshToken.update({
      where: { id: matchedToken.id },
      data: { isRevoked: true, revokedAt: new Date() },
    });

    // Issue new token pair
    return this.login(matchedUser);
  }

  async logout(userId: string, refreshToken?: string): Promise<void> {
    if (refreshToken) {
      const tokens = await this.prisma.refreshToken.findMany({
        where: { userId, isRevoked: false },
      });

      for (const token of tokens) {
        try {
          const isValid = await argon2.verify(token.tokenHash, refreshToken);
          if (isValid) {
            await this.prisma.refreshToken.update({
              where: { id: token.id },
              data: { isRevoked: true, revokedAt: new Date() },
            });
            break;
          }
        } catch {
          // Continue
        }
      }
    } else {
      // Revoke all tokens for user
      await this.prisma.refreshToken.updateMany({
        where: { userId, isRevoked: false },
        data: { isRevoked: true, revokedAt: new Date() },
      });
    }

    this.logger.log(`User logged out: ${userId}`);
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new BadRequestException('User not found');

    const valid = await argon2.verify(user.passwordHash, currentPassword);
    if (!valid) throw new BadRequestException('Current password is incorrect');

    const newHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });

    // Revoke all refresh tokens
    await this.prisma.refreshToken.updateMany({
      where: { userId, isRevoked: false },
      data: { isRevoked: true, revokedAt: new Date() },
    });
  }
}
