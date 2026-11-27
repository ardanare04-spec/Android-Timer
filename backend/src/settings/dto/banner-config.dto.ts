import { IsBoolean, IsInt, IsNotEmpty, IsString, Max, MaxLength, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class BannerConfigDto {
  @ApiProperty({ default: true })
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ default: 15, description: 'Seconds to show transparent banner at session start' })
  @IsInt()
  @Min(3)
  @Max(120)
  initialShowSeconds: number;

  @ApiProperty({ default: 15, description: 'Minutes before expiry to show reminder banner' })
  @IsInt()
  @Min(1)
  @Max(120)
  reminderThresholdMinutes: number;

  @ApiProperty({ default: 'Sesi dimulai. Selamat menikmati!' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  startMessage: string;

  @ApiProperty({ default: 'Waktu hampir habis! Silakan hubungi kasir untuk perpanjangan.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  reminderMessage: string;
}
