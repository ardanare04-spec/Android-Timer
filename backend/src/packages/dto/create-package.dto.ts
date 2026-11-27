import { IsString, IsNotEmpty, IsInt, IsPositive, IsOptional, IsBoolean, Min, Max, MaxLength } from 'class-validator';

export class CreatePackageDto {
  @IsString() @IsNotEmpty() @MaxLength(100)
  name: string;

  @IsInt() @IsPositive() @Min(60) @Max(86400 * 7)
  durationSeconds: number;

  @IsOptional() @IsString()
  description?: string;

  @IsOptional() @IsBoolean()
  isActive?: boolean;

  @IsOptional() @IsInt()
  sortOrder?: number;
}
