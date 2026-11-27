import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { DevicesService } from './devices.service';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { HeartbeatDto } from './dto/heartbeat.dto';
import { DeviceCapabilitiesDto } from './dto/device-capabilities.dto';
import { ApprovePairingDto } from './dto/approve-pairing.dto';
import { UpdateDeviceNameDto } from './dto/update-device-name.dto';
import { LockDeviceDto, SetLockModeDto } from './dto/lock-device.dto';
import { DeviceEventDto } from './dto/device-event.dto';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { DeviceAuthGuard } from '../common/guards/device-auth.guard';
import { UserRole, User, Device } from '@prisma/client';
import { Throttle } from '@nestjs/throttler';

@ApiTags('devices')
@ApiBearerAuth()
@Controller({ path: 'devices', version: '1' })
export class DevicesController {
  constructor(private devicesService: DevicesService) {}

  // Android calls this — no auth required
  @Public()
  @Post('register')
  @Throttle({ long: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Register Android device' })
  register(@Body() dto: RegisterDeviceDto) {
    return this.devicesService.register(dto);
  }

  // Admin/Cashier approves pairing from dashboard
  @Post('approve-pairing')
  @Roles(UserRole.ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Approve device pairing' })
  approvePairing(@Body() dto: ApprovePairingDto, @CurrentUser() user: User) {
    return this.devicesService.approvePairing(dto.pairingCode, user.siteId, dto.deviceName);
  }

  // ---------------------------------------------------------
  // Authenticated Android Device Endpoints (X-Device-Id + X-Device-Secret)
  // ---------------------------------------------------------
  @Public()
  @UseGuards(DeviceAuthGuard)
  @Post('heartbeat')
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'X-Device-Id', required: true })
  @ApiHeader({ name: 'X-Device-Secret', required: true })
  @ApiOperation({ summary: 'Authenticated device heartbeat' })
  deviceHeartbeat(@Request() req: { device: Device }, @Body() dto: HeartbeatDto) {
    return this.devicesService.heartbeat(req.device.id, dto);
  }

  @Public()
  @UseGuards(DeviceAuthGuard)
  @Get('me')
  @ApiHeader({ name: 'X-Device-Id', required: true })
  @ApiHeader({ name: 'X-Device-Secret', required: true })
  @ApiOperation({ summary: 'Get authenticated device profile' })
  getMe(@Request() req: { device: Device }) {
    const { deviceSecret, ...safeDevice } = req.device;
    return safeDevice;
  }

  @Public()
  @UseGuards(DeviceAuthGuard)
  @Get('capabilities')
  @ApiHeader({ name: 'X-Device-Id', required: true })
  @ApiHeader({ name: 'X-Device-Secret', required: true })
  @ApiOperation({ summary: 'Get authenticated device capabilities' })
  getCapabilities(@Request() req: { device: Device }) {
    const d = req.device;
    return {
      deviceId: d.id,
      androidVersion: d.androidVersion,
      sdkVersion: d.sdkVersion,
      manufacturer: d.manufacturer,
      model: d.model,
      appVersion: d.appVersion,
      overlaySupported: d.overlaySupported,
      overlayPermissionGranted: d.overlayPermissionGranted,
      sleepSupported: d.sleepSupported,
      bootReceiverSupported: d.bootReceiverSupported,
      foregroundServiceActive: d.foregroundServiceActive,
      deviceOwnerActive: d.deviceOwnerActive,
    };
  }

  @Public()
  @UseGuards(DeviceAuthGuard)
  @Post('capabilities')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiHeader({ name: 'X-Device-Id', required: true })
  @ApiHeader({ name: 'X-Device-Secret', required: true })
  @ApiOperation({ summary: 'Report authenticated device capabilities' })
  reportCapabilities(@Request() req: { device: Device }, @Body() dto: DeviceCapabilitiesDto) {
    return this.devicesService.updateCapabilities(req.device.id, dto);
  }

  @Public()
  @UseGuards(DeviceAuthGuard)
  @Post('reconnect')
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'X-Device-Id', required: true })
  @ApiHeader({ name: 'X-Device-Secret', required: true })
  @ApiOperation({ summary: 'Reconnect and sync active session' })
  reconnect(@Request() req: { device: Device }) {
    return this.devicesService.reconnect(req.device.id);
  }

  @Public()
  @UseGuards(DeviceAuthGuard)
  @Post('events')
  @HttpCode(HttpStatus.CREATED)
  @ApiHeader({ name: 'X-Device-Id', required: true })
  @ApiHeader({ name: 'X-Device-Secret', required: true })
  @ApiOperation({ summary: 'Report device event' })
  reportEvent(@Request() req: { device: Device }, @Body() dto: DeviceEventDto) {
    return this.devicesService.recordEvent(req.device.id, dto.eventType, dto.payload);
  }

  // Legacy / ID-based device endpoints for compatibility
  @Public()
  @Post(':id/heartbeat')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Device heartbeat by ID (from Android)' })
  heartbeat(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HeartbeatDto,
  ) {
    return this.devicesService.heartbeat(id, dto);
  }

  @Public()
  @Post(':id/capabilities')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Report device capabilities by ID (from Android)' })
  updateCapabilities(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeviceCapabilitiesDto,
  ) {
    return this.devicesService.updateCapabilities(id, dto);
  }

  // ---------------------------------------------------------
  // Dashboard / Admin / Cashier Endpoints
  // ---------------------------------------------------------
  @Get()
  @ApiOperation({ summary: 'List all devices for site' })
  findAll(@CurrentUser() user: User) {
    return this.devicesService.findAll(user.siteId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get device details' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.devicesService.findOne(id, user.siteId);
  }

  @Get(':id/diagnostics')
  @Roles(UserRole.ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Get device diagnostics' })
  getDiagnostics(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.devicesService.getDiagnostics(id, user.siteId);
  }

  @Put(':id/name')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Update device name' })
  updateName(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeviceNameDto,
    @CurrentUser() user: User,
  ) {
    return this.devicesService.updateName(id, dto.name, user.siteId);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete device' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.devicesService.remove(id, user.siteId);
  }

  // ---------------------------------------------------------
  // Device Lock Control Endpoints
  // ---------------------------------------------------------
  @Post(':id/lock')
  @Roles(UserRole.CASHIER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lock device screen' })
  lockDevice(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LockDeviceDto,
    @CurrentUser() user: User,
  ) {
    return this.devicesService.lockDevice(id, user.siteId, dto.lockMode, dto.reason);
  }

  @Post(':id/unlock')
  @Roles(UserRole.CASHIER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unlock device screen' })
  unlockDevice(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.devicesService.unlockDevice(id, user.siteId);
  }

  @Put(':id/lock-mode')
  @Roles(UserRole.CASHIER)
  @ApiOperation({ summary: 'Set default lock mode for device' })
  setLockMode(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetLockModeDto,
    @CurrentUser() user: User,
  ) {
    return this.devicesService.setLockMode(id, user.siteId, dto.lockMode);
  }

  @Get(':id/lock-status')
  @ApiOperation({ summary: 'Get device lock status' })
  getLockStatus(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.devicesService.getLockStatus(id, user.siteId);
  }
}
