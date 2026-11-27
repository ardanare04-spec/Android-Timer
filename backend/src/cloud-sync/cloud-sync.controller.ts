import { Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CloudSyncService } from './cloud-sync.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { User, UserRole } from '@prisma/client';

@ApiTags('cloud-sync')
@ApiBearerAuth()
@Controller({ path: 'cloud-sync', version: '1' })
export class CloudSyncController {
  constructor(private cloudSyncService: CloudSyncService) {}

  @Get('status')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Get outbound cloud sync status' })
  getStatus(@CurrentUser() user: User) {
    return this.cloudSyncService.getStatus(user.siteId);
  }

  @Post('trigger')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Manually trigger outbound cloud sync' })
  triggerSync(@CurrentUser() user: User) {
    return this.cloudSyncService.syncPendingStates(user.siteId);
  }
}
