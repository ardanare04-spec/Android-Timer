import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  Query,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SessionsService } from './sessions.service';
import { StartSessionDto } from './dto/start-session.dto';
import { ExtendSessionDto } from './dto/extend-session.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { User, UserRole } from '@prisma/client';

@ApiTags('sessions')
@ApiBearerAuth()
@Controller({ path: 'sessions', version: '1' })
export class SessionsController {
  constructor(private sessionsService: SessionsService) {}

  @Post('start')
  @Roles(UserRole.CASHIER)
  @ApiOperation({ summary: 'Start a new timer session' })
  start(@Body() dto: StartSessionDto, @CurrentUser() user: User) {
    return this.sessionsService.start(dto, user.id, user.siteId);
  }

  @Post(':id/pause')
  @Roles(UserRole.CASHIER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pause active session' })
  pause(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.sessionsService.pause(id, user.id, user.siteId);
  }

  @Post(':id/resume')
  @Roles(UserRole.CASHIER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resume paused session' })
  resume(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.sessionsService.resume(id, user.id, user.siteId);
  }

  @Post(':id/extend')
  @Roles(UserRole.CASHIER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Extend session duration' })
  extend(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExtendSessionDto,
    @CurrentUser() user: User,
  ) {
    return this.sessionsService.extend(id, dto, user.id, user.siteId);
  }

  @Post(':id/stop')
  @Roles(UserRole.CASHIER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Stop session' })
  stop(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.sessionsService.stop(id, user.id, user.siteId);
  }

  @Get('active')
  @ApiOperation({ summary: 'Get all active sessions' })
  findActive(@CurrentUser() user: User) {
    return this.sessionsService.findActive(user.siteId);
  }

  @Get('history')
  @ApiOperation({ summary: 'Get session history' })
  findHistory(
    @CurrentUser() user: User,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.sessionsService.findHistory(user.siteId, page, limit);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get session by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.sessionsService.findOne(id, user.siteId);
  }
}
