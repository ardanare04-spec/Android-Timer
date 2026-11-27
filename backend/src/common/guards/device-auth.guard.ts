import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as argon2 from 'argon2';

@Injectable()
export class DeviceAuthGuard implements CanActivate {
  constructor(private prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const deviceId = request.headers['x-device-id'] as string | undefined;
    const deviceSecret = request.headers['x-device-secret'] as string | undefined;

    if (!deviceId || !deviceSecret) {
      throw new UnauthorizedException('Missing X-Device-Id or X-Device-Secret header');
    }

    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      include: { deviceSettings: true },
    });

    if (!device) {
      throw new UnauthorizedException('Device not found');
    }

    if (device.status === 'BANNED' || device.status === 'INACTIVE') {
      throw new ForbiddenException(`Device is ${device.status}`);
    }

    const valid = await argon2.verify(device.deviceSecret, deviceSecret).catch(() => false);
    if (!valid) {
      throw new UnauthorizedException('Invalid device credentials');
    }

    request.device = device;
    return true;
  }
}
