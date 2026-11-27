import { Controller, Get, Post, Put, Delete, Body, Param, ParseUUIDPipe, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { PackagesService } from './packages.service';
import { CreatePackageDto } from './dto/create-package.dto';
import { UpdatePackageDto } from './dto/update-package.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { User, UserRole } from '@prisma/client';

@ApiTags('packages')
@ApiBearerAuth()
@Controller({ path: 'packages', version: '1' })
export class PackagesController {
  constructor(private packagesService: PackagesService) {}

  @Get()
  findAll(@CurrentUser() user: User) {
    return this.packagesService.findAll(user.siteId);
  }

  @Post()
  @Roles(UserRole.ADMIN)
  create(@Body() dto: CreatePackageDto, @CurrentUser() user: User) {
    return this.packagesService.create(dto, user.siteId);
  }

  @Put(':id')
  @Roles(UserRole.ADMIN)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePackageDto, @CurrentUser() user: User) {
    return this.packagesService.update(id, dto, user.siteId);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.packagesService.remove(id, user.siteId);
  }

  @Post(':id/toggle')
  @Roles(UserRole.ADMIN)
  toggle(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.packagesService.toggleActive(id, user.siteId);
  }
}
