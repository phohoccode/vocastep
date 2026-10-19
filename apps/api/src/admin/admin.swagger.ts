import { applyDecorators, type Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiProperty,
  ApiPropertyOptional,
  ApiResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import {
  CefrLevel,
  ContentStatus,
  MediaStatus,
  MediaType,
  TopicStatus,
} from '../generated/prisma/enums';
import { ErrorEnvelopeDto } from '../common/http/api-schema.dto';
import { requestIdHeader } from '../config/swagger';
import { PaginationMetaDto } from '../content/content.swagger';

export class AdminMediaDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: MediaType }) type!: MediaType;
  @ApiProperty({ enum: MediaStatus }) status!: MediaStatus;
  @ApiProperty({ type: String, nullable: true }) publicUrl!: string | null;
  @ApiProperty({ type: String, nullable: true }) storageKey!: string | null;
  @ApiProperty({ type: String, nullable: true }) mimeType!: string | null;
  @ApiProperty({ type: String, nullable: true }) storageProvider!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) storageScope!: string | null;
  @ApiProperty({ type: Number, nullable: true }) byteSize!: number | null;
  @ApiProperty({ type: String, nullable: true }) sha256!: string | null;
  @ApiProperty({ type: String, nullable: true }) altText!: string | null;
  @ApiProperty({ type: String, nullable: true }) locale!: string | null;
  @ApiProperty({ type: String, nullable: true }) accent!: string | null;
  @ApiProperty({ type: String, nullable: true }) source!: string | null;
  @ApiProperty({ type: String, nullable: true }) attribution!: string | null;
  @ApiProperty({ type: String, nullable: true }) license!: string | null;
  @ApiProperty({ type: String, nullable: true }) reviewedById!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  reviewedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) rejectionReason!:
    string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}
export class AdminSenseDto {
  @ApiProperty() id!: string;
  @ApiProperty() entryId!: string;
  @ApiProperty() meaningVi!: string;
  @ApiProperty({ enum: CefrLevel }) cefrLevel!: CefrLevel;
  @ApiProperty({ enum: ContentStatus }) status!: ContentStatus;
  @ApiProperty({ type: String, nullable: true }) definitionEn!: string | null;
  @ApiProperty({ type: String, nullable: true }) partOfSpeech!: string | null;
  @ApiProperty({ type: String, nullable: true }) exampleSentence!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) exampleTranslationVi!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) imageMediaId!: string | null;
  @ApiPropertyOptional({ type: AdminMediaDto, nullable: true })
  imageMedia?: AdminMediaDto | null;
  @ApiPropertyOptional({ type: () => AdminEntryDto })
  entry?: Omit<AdminEntryDto, 'senses'>;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}
export class AdminEntryDto {
  @ApiProperty() id!: string;
  @ApiProperty() headword!: string;
  @ApiProperty() normalizedHeadword!: string;
  @ApiProperty({ enum: ContentStatus }) status!: ContentStatus;
  @ApiProperty({ type: String, nullable: true }) ipa!: string | null;
  @ApiProperty({ type: String, nullable: true }) pronunciationAudioId!:
    string | null;
  @ApiPropertyOptional({ type: AdminMediaDto, nullable: true })
  pronunciationAudio?: AdminMediaDto | null;
  @ApiPropertyOptional({ type: () => [AdminSenseDto] })
  senses?: AdminSenseDto[];
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}
export class AdminAssociationDto {
  @ApiProperty() topicId!: string;
  @ApiProperty({
    description: 'Composite association identity within the topic.',
  })
  vocabularySenseId!: string;
  @ApiProperty() displayOrder!: number;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
  @ApiPropertyOptional({ type: AdminSenseDto }) vocabularySense?: AdminSenseDto;
}
export class AdminTopicDto {
  @ApiProperty() id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ enum: CefrLevel }) cefrLevel!: CefrLevel;
  @ApiProperty({ enum: TopicStatus }) status!: TopicStatus;
  @ApiProperty() displayOrder!: number;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  publishedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) coverMediaId!: string | null;
  @ApiPropertyOptional({ type: AdminMediaDto, nullable: true })
  coverMedia?: AdminMediaDto | null;
  @ApiPropertyOptional() vocabularyCount?: number;
  @ApiPropertyOptional({ type: [AdminAssociationDto] })
  vocabulary?: AdminAssociationDto[];
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}
export function AdminResponse(
  model: Type<unknown>,
  status = 200,
  array = false,
) {
  return applyDecorators(
    ApiExtraModels(model, PaginationMetaDto),
    ApiResponse({
      status,
      description: 'ADMIN-only result in standard success envelope.',
      headers: { 'X-Request-ID': requestIdHeader },
      schema: {
        type: 'object',
        required: ['success', 'message', 'data', ...(array ? ['meta'] : [])],
        properties: {
          success: { type: 'boolean', enum: [true] },
          message: { type: 'string' },
          data: array
            ? { type: 'array', items: { $ref: getSchemaPath(model) } }
            : { $ref: getSchemaPath(model) },
          ...(array
            ? { meta: { $ref: getSchemaPath(PaginationMetaDto) } }
            : {}),
        },
      },
    }),
  );
}
export function AdminErrors() {
  return applyDecorators(
    ...[400, 401, 403, 404, 409, 503].map((status) =>
      ApiResponse({
        status,
        type: ErrorEnvelopeDto,
        description: (
          {
            400: 'Invalid fields or publication quality gate failed; actionable field/relation details.',
            401: 'Missing/invalid bearer access token.',
            403: 'Active identity is not ADMIN or write Origin is not trusted.',
            404: 'Referenced content/association does not exist.',
            409: 'Unpublish required, uniqueness conflict, invalid lifecycle or concurrent change.',
            503: 'Authentication disabled or persistence unavailable.',
          } as Record<number, string>
        )[status],
      }),
    ),
  );
}
