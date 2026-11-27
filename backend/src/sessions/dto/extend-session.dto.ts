import { IsInt, IsPositive, Min, Max } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ExtendSessionDto {
  @ApiProperty({ description: 'Additional seconds to add', minimum: 60, maximum: 86400 })
  @IsInt()
  @IsPositive()
  @Min(60)
  @Max(86400)
  additionalSeconds: number;
}
