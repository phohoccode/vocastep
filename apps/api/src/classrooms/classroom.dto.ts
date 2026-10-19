import { Transform } from 'class-transformer';
import {
  ApiHideProperty,
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  Equals,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { CefrLevel, ClassroomStatus } from '../generated/prisma/enums';
import { PaginationDto } from '../content/content.dto';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
export class CreateClassroomDto {
  @ApiProperty({ maxLength: 160 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  name!: string;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiPropertyOptional({ enum: CefrLevel, nullable: true })
  @IsOptional()
  @IsEnum(CefrLevel)
  targetCefrLevel?: CefrLevel | null;
}
export class UpdateClassroomDto {
  @ApiPropertyOptional({ maxLength: 160 })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiPropertyOptional({ enum: CefrLevel, nullable: true })
  @IsOptional()
  @IsEnum(CefrLevel)
  targetCefrLevel?: CefrLevel | null;
}
export class ClassroomQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: ClassroomStatus })
  @IsOptional()
  @IsEnum(ClassroomStatus)
  status?: ClassroomStatus;
}
export class ClassroomIdDto {
  @ApiProperty({ maxLength: 30 })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  classroomId!: string;
}
export class MembershipIdDto extends ClassroomIdDto {
  @ApiProperty({ maxLength: 30 })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  membershipId!: string;
}
export class EmptyClassroomDto {
  @ApiHideProperty()
  @Equals(undefined)
  declare readonly fields?: never;
}
export class JoinClassroomDto {
  @ApiProperty({
    description:
      '32 hexadecimal characters; trim and uppercase accepted. Send only in body.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(/^[a-f0-9]{32}$/)
  code!: string;
}
