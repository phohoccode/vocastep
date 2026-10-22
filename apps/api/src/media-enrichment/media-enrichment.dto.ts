import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Equals,
  IsIn,
  IsInt,
  IsNumber,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
const optional = (_o: unknown, value: unknown) => value !== undefined;
export class ImageSearchDto {
  @ApiProperty()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  senseId!: string;
  @ApiPropertyOptional({ minLength: 1, maxLength: 160 })
  @ValidateIf(optional)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  query?: string;
  @ApiPropertyOptional({ enum: ['WIKIMEDIA'] })
  @ValidateIf(optional)
  @Equals('WIKIMEDIA')
  provider?: 'WIKIMEDIA';
  @ApiPropertyOptional({ minimum: 1, maximum: 20, default: 1 })
  @ValidateIf(optional)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  page?: number;
}
export class ImageImportDto {
  @ApiProperty()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  senseId!: string;
  @ApiProperty({ description: 'Numeric Commons page ID' })
  @Matches(/^[1-9][0-9]{0,11}$/)
  candidateId!: string;
  @ApiProperty({ enum: ['WIKIMEDIA'] })
  @Equals('WIKIMEDIA')
  provider!: 'WIKIMEDIA';
  @ApiProperty({ enum: [true] })
  @Equals(true)
  confirmRights!: true;
  @ApiProperty({ minLength: 10, maxLength: 1000 })
  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  @Matches(/\S/)
  verificationEvidence!: string;
  @ApiProperty({ minLength: 1, maxLength: 255 })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Matches(/\S/)
  altText!: string;
  @ApiPropertyOptional({ enum: [true] })
  @ValidateIf(optional)
  @Equals(true)
  acceptShareAlike?: true;
}
export class TtsEstimateDto {
  @ApiProperty()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  entryId!: string;
  @ApiProperty({ enum: ['en-US', 'en-GB'] })
  @IsIn(['en-US', 'en-GB'])
  locale!: 'en-US' | 'en-GB';
  @ApiProperty({ description: 'Exact Standard voice name from GET tts/voices' })
  @Matches(/^(?:en-US|en-GB)-Standard-[A-Z]$/)
  voice!: string;
  @ApiProperty({ minimum: 0.75, maximum: 1.25 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0.75)
  @Max(1.25)
  speakingRate!: number;
  @ApiProperty({ enum: ['MP3'] }) @Equals('MP3') format!: 'MP3';
}
export class TtsGenerateDto extends TtsEstimateDto {
  @ApiProperty({ enum: [true] })
  @Equals(true)
  confirmRights!: true;
}

export class OperationIdDto {
  @ApiProperty()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  id!: string;
}
