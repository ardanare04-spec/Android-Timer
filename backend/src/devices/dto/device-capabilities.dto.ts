import { IsBoolean, IsOptional, IsString, IsInt } from 'class-validator';

export class DeviceCapabilitiesDto {
  @IsBoolean()
  overlaySupported: boolean;

  @IsBoolean()
  overlayPermissionGranted: boolean;

  @IsBoolean()
  sleepSupported: boolean;

  @IsBoolean()
  bootReceiverSupported: boolean;

  @IsBoolean()
  foregroundServiceActive: boolean;

  @IsBoolean()
  deviceOwnerActive: boolean;

  @IsOptional()
  @IsString()
  androidVersion?: string;

  @IsOptional()
  @IsInt()
  sdkVersion?: number;

  @IsOptional()
  @IsString()
  appVersion?: string;
}
