import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../common/prisma/prisma.service';
import { BannerConfigDto } from './dto/banner-config.dto';

export const DEFAULT_BANNER_CONFIG: BannerConfigDto = {
  enabled: true,
  initialShowSeconds: 15,
  reminderThresholdMinutes: 15,
  startMessage: 'Sesi dimulai. Selamat menikmati!',
  reminderMessage: 'Waktu hampir habis! Silakan hubungi kasir untuk perpanjangan.',
};

@Injectable()
export class SettingsService {
  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
  ) {}

  async getBannerConfig(siteId: string): Promise<BannerConfigDto> {
    const row = await this.prisma.systemSettings.findUnique({
      where: { siteId_key: { siteId, key: 'banner_config' } },
    });
    if (!row || typeof row.value !== 'object' || row.value === null) {
      return { ...DEFAULT_BANNER_CONFIG };
    }
    return { ...DEFAULT_BANNER_CONFIG, ...(row.value as Record<string, any>) };
  }

  async updateBannerConfig(siteId: string, dto: BannerConfigDto): Promise<BannerConfigDto> {
    await this.prisma.systemSettings.upsert({
      where: { siteId_key: { siteId, key: 'banner_config' } },
      create: {
        siteId,
        key: 'banner_config',
        value: dto as any,
        description: 'Android transparent timer banner & reminder configuration',
      },
      update: {
        value: dto as any,
      },
    });

    this.eventEmitter.emit('config.banner_updated', { siteId, bannerConfig: dto });
    return dto;
  }
}
