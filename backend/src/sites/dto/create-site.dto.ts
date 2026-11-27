import { IsString, IsNotEmpty, IsOptional, IsEmail, MinLength, MaxLength, Matches } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateSiteDto {
  @ApiProperty({ example: 'Cabang Jakarta Selatan' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'JKT01' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  @Matches(/^[A-Z0-9_-]+$/, { message: 'Site code must be uppercase alphanumeric, - or _' })
  code: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  // Initial tenant admin account
  @ApiProperty({ example: 'admin_jkt01' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  adminUsername: string;

  @ApiProperty({ example: 'admin@jkt01.local' })
  @IsEmail()
  adminEmail: string;

  @ApiProperty({ example: 'Admin Cabang JKT01' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  adminFullName: string;

  @ApiProperty({ example: 'Pass1234!' })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message: 'Admin password must contain uppercase, lowercase, and number',
  })
  adminPassword: string;
}

export class UpdateSiteDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;
}
