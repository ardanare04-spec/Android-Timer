import { IsEnum, IsOptional, IsObject } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DeviceEventType } from '@prisma/client';

export class DeviceEventDto {
  @ApiProperty({ enum: DeviceEventType })
  @IsEnum(DeviceEventType)
  eventType: DeviceEventType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  payload?: Record<string, any>;
}
