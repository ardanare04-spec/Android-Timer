import { IsString, IsNotEmpty, IsEmail, IsEnum, MinLength, Matches, MaxLength } from 'class-validator';
import { UserRole } from '@prisma/client';

export class CreateUserDto {
  @IsString() @IsNotEmpty() @MaxLength(50)
  username: string;

  @IsEmail()
  email: string;

  @IsString() @IsNotEmpty() @MinLength(8)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message: 'Password must contain uppercase, lowercase, and number',
  })
  password: string;

  @IsEnum(UserRole)
  role: UserRole;

  @IsString() @IsNotEmpty() @MaxLength(100)
  fullName: string;
}
