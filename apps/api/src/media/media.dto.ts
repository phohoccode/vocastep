import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { MediaType } from '../generated/prisma/enums';

export class UploadIntentDto {
  @ApiProperty({
    format: 'uuid',
    description: 'Reuse only for an identical create request.',
  })
  @IsUUID('4')
  requestId!: string;
  @ApiProperty({ enum: MediaType }) @IsEnum(MediaType) type!: MediaType;
  @ApiProperty({ maxLength: 120 })
  @IsString()
  @Matches(/^[^\\/]{1,120}$/)
  filename!: string;
  @ApiProperty({
    description:
      'Audio: audio/mpeg (.mp3), audio/wav (.wav), audio/ogg (.ogg), audio/mp4 (.m4a, AAC-LC audio only). audio/x-m4a is normalized to audio/mp4. Send the exact returned ticket.headers on PUT.',
  })
  @IsString()
  @MaxLength(120)
  mimeType!: string;
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) byteSize!: number;
  @ApiProperty({ description: 'Lowercase SHA-256 hex of the selected file.' })
  @IsString()
  @Matches(/^[a-f0-9]{64}$/)
  sha256!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(255) source!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(500) attribution!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(120) license!: string;
  @ApiPropertyOptional()
  @ValidateIf((_o: unknown, v: unknown) => v !== undefined)
  @IsString()
  @MaxLength(255)
  altText?: string;
  @ApiPropertyOptional()
  @ValidateIf((_o: unknown, v: unknown) => v !== undefined)
  @IsString()
  @MaxLength(20)
  locale?: string;
  @ApiPropertyOptional()
  @ValidateIf((_o: unknown, v: unknown) => v !== undefined)
  @IsString()
  @MaxLength(60)
  accent?: string;
}
export class UploadTicketDto {
  @ApiProperty() id!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
  @ApiProperty({ description: 'Temporary credential; never persist or log.' })
  url!: string;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' } })
  headers!: Record<string, string>;
}
export class MediaPreviewDto {
  @ApiProperty({
    description:
      'Private signed GET, valid for 60 seconds. Never persist or log.',
  })
  url!: string;
}
export class MediaLimitsDto {
  @ApiProperty() imageBytes!: number;
  @ApiProperty() audioBytes!: number;
  @ApiProperty({ type: [String] }) imageTypes!: string[];
  @ApiProperty({ type: [String] }) audioTypes!: string[];
}
export class OutstandingUploadDto {
  @ApiProperty() id!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
  @ApiProperty() cancelled!: boolean;
}
export class OutstandingUploadsResponseDto {
  @ApiProperty({ enum: [true] }) success!: boolean;
  @ApiProperty() message!: string;
  @ApiProperty({ type: [OutstandingUploadDto] }) data!: OutstandingUploadDto[];
}
