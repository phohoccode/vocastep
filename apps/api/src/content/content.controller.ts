import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../common/http/api-response';
import { CEFR_LEVELS } from './cefr.catalog';
import { TopicQueryDto, TopicSlugDto, PaginationDto } from './content.dto';
import { ContentService } from './content.service';
import {
  CatalogueResponse,
  CefrLevelDto,
  PublicTopicDto,
  TopicDetailDto,
  VocabularyPreviewDto,
} from './content.swagger';

@ApiTags('Public catalogue')
@Controller()
export class ContentController {
  constructor(private readonly service: ContentService) {}

  @Get('cefr-levels')
  @ResponseMessage('Target levels retrieved')
  @ApiOperation({
    summary:
      'Public: ordered product target bands; static, no database or authentication required.',
  })
  @CatalogueResponse(CefrLevelDto, true)
  levels() {
    return CEFR_LEVELS;
  }

  @Get('topics')
  @ResponseMessage('Topics retrieved')
  @ApiOperation({
    summary:
      'Public: published topic catalogue with optional target-level/literal search filters and bounded pagination.',
  })
  @CatalogueResponse(PublicTopicDto, true, true)
  list(@Query() query: TopicQueryDto) {
    return this.service.list(query);
  }

  @Get('topics/:slug')
  @ResponseMessage('Topic retrieved')
  @ApiOperation({
    summary:
      'Public: published topic details; unknown/draft/archived all return 404.',
  })
  @CatalogueResponse(TopicDetailDto)
  detail(@Param() params: TopicSlugDto) {
    return this.service.detail(params.slug);
  }

  @Get('topics/:slug/vocabulary-preview')
  @ResponseMessage('Vocabulary preview retrieved')
  @ApiOperation({
    summary:
      'Public: ordered sense-specific vocabulary catalogue. This is not an assessment question payload.',
  })
  @CatalogueResponse(VocabularyPreviewDto, true, true)
  preview(@Param() params: TopicSlugDto, @Query() query: PaginationDto) {
    return this.service.preview(params.slug, query);
  }
}
