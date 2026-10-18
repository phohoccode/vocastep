import { applyDecorators, type Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiOkResponse,
  ApiProperty,
  getSchemaPath,
} from '@nestjs/swagger';
import { requestIdHeader } from '../config/swagger';
import { CefrLevel } from '../generated/prisma/enums';

export class CefrLevelDto {
  @ApiProperty({ enum: CefrLevel }) code!: CefrLevel;
  @ApiProperty() label!: string;
  @ApiProperty() sortOrder!: number;
  @ApiProperty() description!: string;
}
export class PublicMediaDto {
  @ApiProperty({ enum: ['IMAGE', 'AUDIO'] }) type!: string;
  @ApiProperty() url!: string;
  @ApiProperty({ type: String, nullable: true }) mimeType!: string | null;
  @ApiProperty({ type: String, nullable: true }) altText!: string | null;
  @ApiProperty({ type: String, nullable: true }) locale!: string | null;
  @ApiProperty({ type: String, nullable: true }) accent!: string | null;
  @ApiProperty({ type: String, nullable: true }) source!: string | null;
  @ApiProperty({ type: String, nullable: true }) attribution!: string | null;
  @ApiProperty({ type: String, nullable: true }) license!: string | null;
}
export class PublicTopicDto {
  @ApiProperty() id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ type: CefrLevelDto }) level!: CefrLevelDto;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  publishedAt!: string | null;
  @ApiProperty({ type: PublicMediaDto, nullable: true })
  cover!: PublicMediaDto | null;
}
export class PaginationMetaDto {
  @ApiProperty() page!: number;
  @ApiProperty() limit!: number;
  @ApiProperty() total!: number;
  @ApiProperty() totalPages!: number;
}
export class TopicDetailDto extends PublicTopicDto {
  @ApiProperty() vocabularyCount!: number;
}
export class VocabularyPreviewDto {
  @ApiProperty() senseId!: string;
  @ApiProperty() headword!: string;
  @ApiProperty() meaningVi!: string;
  @ApiProperty({ type: String, nullable: true }) definitionEn!: string | null;
  @ApiProperty({ type: String, nullable: true }) partOfSpeech!: string | null;
  @ApiProperty({ type: String, nullable: true }) exampleSentence!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) exampleTranslationVi!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) ipa!: string | null;
  @ApiProperty({ type: CefrLevelDto }) topicLevel!: CefrLevelDto;
  @ApiProperty({ type: CefrLevelDto }) senseLevel!: CefrLevelDto;
  @ApiProperty({ type: PublicMediaDto, nullable: true })
  image!: PublicMediaDto | null;
  @ApiProperty({ type: PublicMediaDto, nullable: true })
  audio!: PublicMediaDto | null;
  @ApiProperty() displayOrder!: number;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
}

export function CatalogueResponse(
  model: Type<unknown>,
  array = false,
  paginated = false,
) {
  return applyDecorators(
    ApiExtraModels(model, PaginationMetaDto),
    ApiOkResponse({
      description: 'Public success envelope; authentication is not required.',
      headers: { 'X-Request-ID': requestIdHeader },
      schema: {
        type: 'object',
        required: [
          'success',
          'message',
          'data',
          ...(paginated ? ['meta'] : []),
        ],
        properties: {
          success: { type: 'boolean', enum: [true] },
          message: { type: 'string' },
          data: array
            ? { type: 'array', items: { $ref: getSchemaPath(model) } }
            : { $ref: getSchemaPath(model) },
          ...(paginated
            ? { meta: { $ref: getSchemaPath(PaginationMetaDto) } }
            : {}),
        },
      },
    }),
  );
}
