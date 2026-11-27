import {
  IsUUID,
  IsNotEmpty,
  IsOptional,
  IsInt,
  IsPositive,
  IsString,
  IsEnum,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OverlayMode } from '@prisma/client';

export class StartSessionDto {
  @ApiProperty()
  @IsUUID()
  @IsNotEmpty()
  deviceId: string;

  @ApiPropertyOptional({ description: 'Package ID (use this OR durationSeconds)' })
  @IsOptional()
  @IsUUID()
  packageId?: string;

  @ApiPropertyOptional({ description: 'Custom duration in seconds' })
  @IsOptional()
  @IsInt()
  @IsPositive()
  durationSeconds?: number;

  @ApiPropertyOptional({ enum: OverlayMode, default: OverlayMode.BLACK_SCREEN })
  @IsOptional()
  @IsEnum(OverlayMode)
  lockMode?: OverlayMode;

  @ApiPropertyOptional({ description: 'Idempotency key to prevent duplicates' })
  @IsOptional()
  @IsString()
  idempotencyKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}
