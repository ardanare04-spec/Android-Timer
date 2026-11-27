import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { User, UserRole } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { BannerConfigDto } from './dto/banner-config.dto';
import { SettingsService } from './settings.service';

@ApiTags('settings')
@ApiBearerAuth()
@Controller({ path: 'settings', version: '1' })
export class SettingsController {
  constructor(private settingsService: SettingsService) {}

  @Get('banner')
  @ApiOperation({ summary: 'Get transparent timer banner & reminder config for current site' })
  getBannerConfig(@CurrentUser() user: User) {
    return this.settingsService.getBannerConfig(user.siteId);
  }

  @Put('banner')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Update transparent timer banner & reminder config for current site' })
  updateBannerConfig(@CurrentUser() user: User, @Body() dto: BannerConfigDto) {
    return this.settingsService.updateBannerConfig(user.siteId, dto);
  }
}
