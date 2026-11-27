import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OverlayMode } from '@prisma/client';

export class SetLockModeDto {
  @ApiProperty({ enum: OverlayMode })
  @IsEnum(OverlayMode)
  lockMode: OverlayMode;
}

export class LockDeviceDto {
  @ApiPropertyOptional({ enum: OverlayMode })
  @IsOptional()
  @IsEnum(OverlayMode)
  lockMode?: OverlayMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}
