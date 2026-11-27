import { IsString, IsNotEmpty, MaxLength } from 'class-validator';

export class UpdateDeviceNameDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;
}
