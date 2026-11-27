import { IsString, IsNotEmpty, IsOptional, Length, MaxLength } from 'class-validator';

export class ApprovePairingDto {
  @IsString()
  @IsNotEmpty()
  @Length(6, 10)
  pairingCode: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  deviceName?: string;
}
