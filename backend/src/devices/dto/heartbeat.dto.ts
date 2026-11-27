import { IsOptional, IsString, IsBoolean, IsNumber } from 'class-validator';

export class HeartbeatDto {
  @IsOptional()
  @IsString()
  sessionId?: string;

  @IsOptional()
  @IsNumber()
  remainingSeconds?: number;

  @IsOptional()
  @IsBoolean()
  foregroundServiceActive?: boolean;

  @IsOptional()
  @IsString()
  ipAddress?: string;

  @IsOptional()
  @IsString()
  overlayMode?: string;
}
