import { ApiHideProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Equals, IsEnum, IsOptional } from 'class-validator';
import { CefrLevel } from '../generated/prisma/enums';
import { PaginationDto } from '../content/content.dto';

export class LearnerProgressQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: CefrLevel })
  @IsOptional()
  @IsEnum(CefrLevel)
  level?: CefrLevel;
}

/** Even parameterless reads reject caller-supplied identity/score fields. */
export class LearnerDashboardQueryDto {
  @ApiHideProperty()
  @Equals(undefined)
  declare readonly queryFields?: never;
}
