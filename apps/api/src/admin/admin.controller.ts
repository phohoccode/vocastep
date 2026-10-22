import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Header,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  AccessTokenGuard,
  AuthEnabledGuard,
  AuthOriginGuard,
  CurrentUser,
} from '../auth/auth.guards';
import type { Identity } from '../auth/auth.repository';
import { AdminGuard } from './admin.guard';
import { AdminService } from './admin.service';
import {
  AdminAssociationDto,
  AdminEntryDto,
  AdminErrors,
  AdminMediaDto,
  AdminResponse,
  AdminTopicDto,
  AdminSenseDto,
} from './admin.swagger';
import {
  AdminIdDto,
  AdminTopicQueryDto,
  AdminTopicCreateDto,
  AdminTopicPatchDto,
  TopicVocabularyCreateDto,
  TopicVocabularyPatchDto,
  AdminEntryQueryDto,
  TopicSenseOptionsQueryDto,
  AdminEntryCreateDto,
  AdminEntryPatchDto,
  AdminSenseCreateDto,
  AdminSensePatchDto,
  AdminMediaQueryDto,
  AdminMediaCreateDto,
  AdminMediaPatchDto,
  MediaRejectDto,
  TopicAssociationParamsDto,
  TopicParamDto,
  EntryParamDto,
  EmptyActionDto,
} from './admin.dto';

@ApiTags('Admin content')
@ApiBearerAuth('accessToken')
@ApiHeader({
  name: 'Origin',
  required: false,
  description:
    'Required for all writes; must equal WEB_ORIGIN. Cross-site Fetch Metadata is rejected.',
})
@AdminErrors()
@UseGuards(AuthEnabledGuard, AccessTokenGuard, AdminGuard, AuthOriginGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly service: AdminService) {}
  @Get('topics')
  @ApiOperation({
    summary: 'ADMIN: list editorial topics with filters and pagination.',
  })
  @AdminResponse(AdminTopicDto, 200, true)
  topics(@Query() query: AdminTopicQueryDto) {
    return this.service.listTopics(query);
  }
  @Post('topics')
  @ApiOperation({ summary: 'ADMIN: create a DRAFT topic.' })
  @AdminResponse(AdminTopicDto, 201)
  createTopic(
    @CurrentUser() actor: Identity,
    @Body() body: AdminTopicCreateDto,
  ) {
    return this.service.createTopic(actor.id, body);
  }
  @Get('topics/:id/readiness')
  @Header('Cache-Control', 'no-store, private')
  @ApiOperation({
    summary:
      'ADMIN: recheck publication and learning readiness without writes or provider calls.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Topic status, canPublish/publicationIssues, learningReady/learningIssues, activityTypes and checkedAt.',
  })
  readiness(@Param() params: AdminIdDto) {
    return this.service.readiness(params.id);
  }
  @Get('topics/:id')
  @ApiOperation({
    summary: 'ADMIN: retrieve editorial topic and ordered exact senses.',
  })
  @AdminResponse(AdminTopicDto)
  topic(@Param() params: AdminIdDto) {
    return this.service.topic(params.id);
  }
  @Patch('topics/:id')
  @ApiOperation({
    summary: 'ADMIN: edit DRAFT topic fields and optional cover.',
  })
  @AdminResponse(AdminTopicDto)
  patchTopic(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Body() body: AdminTopicPatchDto,
  ) {
    return this.service.patchTopic(actor.id, params.id, body);
  }
  @Post('topics/:id/publish')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'ADMIN: atomically check five-sense/media quality gate, publish and audit.',
  })
  @AdminResponse(AdminTopicDto)
  publish(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Body() _body: EmptyActionDto,
  ) {
    void _body;
    return this.service.publish(actor.id, params.id);
  }
  @Post('topics/:id/unpublish')
  @HttpCode(200)
  @ApiOperation({
    summary: 'ADMIN: explicitly unpublish to DRAFT, preserving history.',
  })
  @AdminResponse(AdminTopicDto)
  unpublish(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Body() _body: EmptyActionDto,
  ) {
    void _body;
    return this.service.unpublish(actor.id, params.id);
  }
  @Post('topics/:id/archive')
  @HttpCode(200)
  @ApiOperation({
    summary: 'ADMIN: archive a draft topic without deleting associations.',
  })
  @AdminResponse(AdminTopicDto)
  archiveTopic(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Body() _body: EmptyActionDto,
  ) {
    void _body;
    return this.service.archiveTopic(actor.id, params.id);
  }
  @Get('topics/:topicId/sense-options')
  @ApiOperation({
    summary:
      'ADMIN: page unlinked active senses matching a DRAFT topic level; search headword or Vietnamese meaning.',
  })
  @AdminResponse(AdminSenseDto, 200, true)
  senseOptions(
    @Param() params: TopicParamDto,
    @Query() query: TopicSenseOptionsQueryDto,
  ) {
    return this.service.senseOptions(params.topicId, query);
  }
  @Post('topics/:topicId/vocabulary')
  @ApiOperation({
    summary: 'ADMIN: attach an exact matching-level sense to a draft topic.',
  })
  @AdminResponse(AdminAssociationDto, 201)
  attach(
    @CurrentUser() actor: Identity,
    @Param() params: TopicParamDto,
    @Body() body: TopicVocabularyCreateDto,
  ) {
    return this.service.attach(actor.id, params.topicId, body);
  }
  @Patch('topics/:topicId/vocabulary/:associationId')
  @ApiOperation({
    summary:
      'ADMIN: change association order/note within its route topic; associationId is sense ID.',
  })
  @AdminResponse(AdminAssociationDto)
  patchAssociation(
    @CurrentUser() actor: Identity,
    @Param() params: TopicAssociationParamsDto,
    @Body() body: TopicVocabularyPatchDto,
  ) {
    return this.service.patchAssociation(
      actor.id,
      params.topicId,
      params.associationId,
      body,
    );
  }
  @Delete('topics/:topicId/vocabulary/:associationId')
  @HttpCode(204)
  @ApiOperation({
    summary: 'ADMIN: remove a draft association without deleting the sense.',
  })
  @ApiResponse({ status: 204, description: 'Association removed; no body.' })
  detach(
    @CurrentUser() actor: Identity,
    @Param() params: TopicAssociationParamsDto,
  ) {
    return this.service.detach(actor.id, params.topicId, params.associationId);
  }
  @Get('vocabulary-entries')
  @ApiOperation({ summary: 'ADMIN: list entries and sense summaries.' })
  @AdminResponse(AdminEntryDto, 200, true)
  entries(@Query() query: AdminEntryQueryDto) {
    return this.service.listEntries(query);
  }
  @Post('vocabulary-entries')
  @ApiOperation({
    summary:
      'ADMIN: create a DRAFT entry with server-derived canonical lookup form.',
  })
  @AdminResponse(AdminEntryDto, 201)
  createEntry(
    @CurrentUser() actor: Identity,
    @Body() body: AdminEntryCreateDto,
  ) {
    return this.service.createEntry(actor.id, body);
  }
  @Get('vocabulary-entries/:id')
  @ApiOperation({
    summary: 'ADMIN: retrieve entry, senses and editorial media.',
  })
  @AdminResponse(AdminEntryDto)
  entry(@Param() params: AdminIdDto) {
    return this.service.entry(params.id);
  }
  @Patch('vocabulary-entries/:id')
  @ApiOperation({
    summary:
      'ADMIN: edit entry/attach pronunciation only after unpublishing affected topics.',
  })
  @AdminResponse(AdminEntryDto)
  patchEntry(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Body() body: AdminEntryPatchDto,
  ) {
    return this.service.patchEntry(actor.id, params.id, body);
  }
  @Post('vocabulary-entries/:id/archive')
  @HttpCode(200)
  @ApiOperation({ summary: 'ADMIN: archive an entry without deleting senses.' })
  @AdminResponse(AdminEntryDto)
  archiveEntry(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Body() _body: EmptyActionDto,
  ) {
    void _body;
    return this.service.archiveEntry(actor.id, params.id);
  }
  @Post('vocabulary-entries/:entryId/senses')
  @ApiOperation({
    summary: 'ADMIN: create a DRAFT sense for an existing active entry.',
  })
  @AdminResponse(AdminSenseDto, 201)
  createSense(
    @CurrentUser() actor: Identity,
    @Param() params: EntryParamDto,
    @Body() body: AdminSenseCreateDto,
  ) {
    return this.service.createSense(actor.id, params.entryId, body);
  }
  @Patch('vocabulary-senses/:id')
  @ApiOperation({
    summary:
      'ADMIN: edit sense/image while preserving all association levels and publication safety.',
  })
  @AdminResponse(AdminSenseDto)
  patchSense(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Body() body: AdminSensePatchDto,
  ) {
    return this.service.patchSense(actor.id, params.id, body);
  }
  @Post('vocabulary-senses/:id/archive')
  @HttpCode(200)
  @ApiOperation({
    summary: 'ADMIN: archive sense only after unpublishing affected topics.',
  })
  @AdminResponse(AdminSenseDto)
  archiveSense(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Body() _body: EmptyActionDto,
  ) {
    void _body;
    return this.service.archiveSense(actor.id, params.id);
  }
  @Get('media-assets')
  @ApiOperation({
    summary:
      'ADMIN: search media ID/metadata with type/review status filters and stable pagination.',
  })
  @AdminResponse(AdminMediaDto, 200, true)
  media(@Query() query: AdminMediaQueryDto) {
    return this.service.listMedia(query);
  }
  @Post('media-assets')
  @ApiOperation({
    summary:
      'ADMIN: create unapproved metadata only; no URL fetching or binary upload.',
  })
  @AdminResponse(AdminMediaDto, 201)
  createMedia(
    @CurrentUser() actor: Identity,
    @Body() body: AdminMediaCreateDto,
  ) {
    return this.service.createMedia(actor.id, body);
  }
  @Patch('media-assets/:id')
  @ApiOperation({
    summary:
      'ADMIN: edit pending/rejected media and clear prior review. Reject approved media first.',
  })
  @AdminResponse(AdminMediaDto)
  patchMedia(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Body() body: AdminMediaPatchDto,
  ) {
    return this.service.patchMedia(actor.id, params.id, body);
  }
  @Post('media-assets/:id/approve')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'ADMIN: assert metadata/licensing review; never independently verifies URL/license.',
  })
  @AdminResponse(AdminMediaDto)
  approve(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Body() _body: EmptyActionDto,
  ) {
    void _body;
    return this.service.approve(actor.id, params.id);
  }
  @Post('media-assets/:id/reject')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'ADMIN: reject/revoke with internal reason; published dependents must be unpublished first.',
  })
  @AdminResponse(AdminMediaDto)
  reject(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Body() body: MediaRejectDto,
  ) {
    return this.service.reject(actor.id, params.id, body.reason);
  }
}
