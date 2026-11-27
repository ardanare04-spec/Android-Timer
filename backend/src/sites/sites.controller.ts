import { Controller, Get, Post, Put, Body, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { SitesService } from './sites.service';
import { CreateSiteDto, UpdateSiteDto } from './dto/create-site.dto';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User, UserRole } from '@prisma/client';

@ApiTags('sites')
@ApiBearerAuth()
@Controller({ path: 'sites', version: '1' })
export class SitesController {
  constructor(private sitesService: SitesService) {}

  @Get()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'List sites (SUPER_ADMIN sees all, ADMIN sees own site)' })
  findAll(@CurrentUser() user: User) {
    return this.sitesService.findAll(user);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN)
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.sitesService.findOne(id, user);
  }

  @Post()
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create new tenant site + initial ADMIN account' })
  create(@Body() dto: CreateSiteDto) {
    return this.sitesService.createTenant(dto);
  }

  @Put(':id')
  @Roles(UserRole.ADMIN)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSiteDto,
    @CurrentUser() user: User,
  ) {
    return this.sitesService.update(id, dto, user);
  }

  @Post(':id/toggle')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Enable/disable tenant site (SUPER_ADMIN only)' })
  toggle(@Param('id', ParseUUIDPipe) id: string) {
    return this.sitesService.toggleActive(id);
  }
}
