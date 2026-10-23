import {
  Injectable,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ACTIVITY_ORDER, contentSnapshot } from '../learning/learning.engine';
import { LearningTopicNotReadyException } from '../learning/learning-readiness.error';
import {
  enrichmentRightsValid,
  enrichmentTargetValid,
  enrichmentTextValid,
  enrichmentStorageValid,
} from '../media-enrichment/media-rights';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../config/environment';
import { mediaGatewayUrl } from '../config/media-url';
import { MediaService, storageScope } from '../media/media.service';
import { mediaError } from '../media/media-error';
import { ResponsePayload } from '../common/http/api-response';
import { RequestValidationException } from '../common/http/validation.exception';
import type { Prisma, Topic } from '../generated/prisma/client';
import { AdminRepository, AdminUnitOfWork } from './admin.repository';
import { PublicationService, usablePublicUrl } from './publication.service';
import {
  conflict,
  invalid,
  issue,
  ContentConflictException,
} from './content-errors';
import type { PaginationDto } from '../content/content.dto';
import type {
  AdminTopicCreateDto,
  AdminTopicPatchDto,
  AdminTopicQueryDto,
  TopicVocabularyCreateDto,
  TopicVocabularyPatchDto,
  AdminEntryCreateDto,
  AdminEntryPatchDto,
  AdminEntryQueryDto,
  TopicSenseOptionsQueryDto,
  AdminSenseCreateDto,
  AdminSensePatchDto,
  AdminMediaCreateDto,
  AdminMediaPatchDto,
  AdminMediaQueryDto,
} from './admin.dto';

export function canonicalHeadword(value: string): string {
  const normalized = value.trim().normalize('NFC').toLowerCase();
  if (normalized.length > 255)
    invalid(
      'headword',
      'lookupTooLong',
      'The normalized lookup form must fit 255 characters.',
    );
  return normalized;
}
const literal = (value?: string) => value?.replace(/[\\%_]/g, '\\$&');
const page = <T>(
  query: PaginationDto,
  result: { records: T[]; total: number },
) =>
  new ResponsePayload(result.records, {
    page: query.page,
    limit: query.limit,
    total: result.total,
    totalPages: Math.ceil(result.total / query.limit),
  });
const defined = <T extends object>(input: T): Partial<T> =>
  Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
const needed = <T>(value: T | null): T => {
  if (!value) throw new NotFoundException();
  return value;
};

@Injectable()
export class AdminService {
  constructor(
    private readonly repository: AdminRepository,
    private readonly publication: PublicationService,
    private readonly media: MediaService,
    @Optional() private readonly config?: ConfigService<Environment, true>,
  ) {}
  private draft(topic: Topic) {
    if (topic.status !== 'DRAFT')
      conflict(
        'status',
        'draftRequired',
        'Unpublish the topic before editing. Archived topics cannot be edited.',
      );
  }
  private async noPublished(
    unit: AdminUnitOfWork,
    where: Prisma.TopicWhereInput,
  ) {
    const topics = await unit.publishedTopics(where);
    if (topics.length)
      throw new ContentConflictException(
        topics
          .slice(0, 20)
          .map((t) =>
            issue(
              'topics',
              'unpublishRequired',
              `Unpublish topic ${t.slug} (${t.id}) before editing its dependencies.`,
            ),
          ),
      );
  }
  private async mediaLink(
    unit: AdminUnitOfWork,
    id: string | null | undefined,
    type: 'IMAGE' | 'AUDIO',
    targetId?: string,
  ) {
    if (!id) return;
    const media = needed(await unit.media(id));
    if (
      !enrichmentStorageValid(media, this.config?.get('MEDIA', { infer: true }))
    )
      invalid(
        'mediaId',
        'mediaStorageScopeMismatch',
        'Select a managed asset in the configured storage scope.',
      );
    if (
      !enrichmentRightsValid(media) ||
      (media.enrichmentProvenance &&
        (!targetId || !enrichmentTargetValid(media, targetId)))
    )
      invalid(
        'mediaId',
        'mediaRightsOrTargetMismatch',
        'Use verified media for its intended entry or sense.',
      );
    if (media.type !== type)
      invalid('mediaId', 'mediaTypeMismatch', `Select a ${type} asset.`);
    // DRAFT metadata may be attached for editing, but never passes publication.
  }
  private async topicLevel(unit: AdminUnitOfWork, topic: Topic, level: string) {
    const full = needed(await unit.topic(topic.id));
    if (
      full.vocabulary.some((link) => link.vocabularySense.cefrLevel !== level)
    )
      invalid(
        'cefrLevel',
        'levelMismatch',
        'Detach or replace mismatched senses before changing the topic level.',
      );
  }
  listTopics(query: AdminTopicQueryDto) {
    const search = literal(query.search);
    return this.repository
      .listTopics(
        {
          status: query.status,
          cefrLevel: query.level,
          ...(search
            ? {
                OR: [
                  { title: { contains: search } },
                  { description: { contains: search } },
                ],
              }
            : {}),
        },
        (query.page - 1) * query.limit,
        query.limit,
      )
      .then((result) =>
        page(query, {
          ...result,
          records: result.records.map(({ _count, ...topic }) => ({
            ...topic,
            vocabularyCount: _count.vocabulary,
          })),
        }),
      );
  }
  async topic(id: string) {
    return needed(await this.repository.topic(id));
  }
  async readiness(id: string) {
    const topic = needed(await this.repository.topic(id));
    const publicationIssues = this.publication.topicIssues(topic);
    const learningIssues = [...publicationIssues];
    const published = topic.status === 'PUBLISHED';
    if (!published || !topic.publishedAt || topic.publishedAt > new Date())
      learningIssues.push(
        issue(
          'status',
          'publicationRequired',
          'Publish explicitly with an effective publication timestamp before learning.',
        ),
      );
    for (const [index, link] of topic.vocabulary.entries())
      if (
        link.vocabularySense.status !== 'PUBLISHED' ||
        link.vocabularySense.entry.status !== 'PUBLISHED'
      )
        learningIssues.push(
          issue(
            `vocabulary.${index}.status`,
            'publishedContentRequired',
            'The linked entry and sense must be published for learning.',
          ),
        );
    let learningReady = false;
    if (!learningIssues.length) {
      try {
        contentSnapshot(
          topic,
          this.publication,
          this.config?.get('MEDIA', { infer: true })?.publicBaseUrl,
          this.config?.get('NODE_ENV', { infer: true }),
        );
        learningReady = true;
      } catch (error) {
        if (!(error instanceof UnprocessableEntityException)) throw error;
        if (
          error instanceof LearningTopicNotReadyException &&
          error.selection
        ) {
          const selection = error.selection;
          learningIssues.push(
            issue(
              'vocabulary',
              'playableSelectionCount',
              `Selected ${selection.selected} of ${selection.linked} reviewed linked items; require ${selection.required}. Distinct words: ${selection.uniqueHeadwords}; images: ${selection.uniqueImages}; audio: ${selection.uniqueAudio}.`,
            ),
          );
          const messages = {
            duplicateHeadword:
              'This headword repeats an earlier selected word.',
            sharedImage:
              'This illustration is already used by an earlier selected word.',
            sharedAudio:
              'This pronunciation audio is already used by an earlier selected word.',
          } as const;
          for (const rejection of selection.rejections)
            for (const code of rejection.codes)
              learningIssues.push(
                issue(
                  `vocabulary.${rejection.index}.${code === 'sharedImage' ? 'image' : code === 'sharedAudio' ? 'audio' : 'headword'}`,
                  code,
                  messages[code],
                ),
              );
        }
        learningIssues.push(
          issue(
            'vocabulary',
            'learningAssetsInvalid',
            'Use at least five distinct answers/images/audio with opaque, unpaired filenames in consistent directories; replace answer-revealing or shared media.',
          ),
        );
      }
    }
    return {
      topicId: id,
      status: topic.status,
      published,
      publishedAt: topic.publishedAt,
      canPublish: topic.status === 'DRAFT' && publicationIssues.length === 0,
      publicationIssues,
      learningReady,
      learningIssues: learningIssues.slice(0, 50),
      issuesTruncated:
        publicationIssues.length === 50 || learningIssues.length > 50,
      activityTypes: ACTIVITY_ORDER,
      checkedAt: new Date().toISOString(),
    };
  }
  createTopic(actor: string, input: AdminTopicCreateDto) {
    return this.repository.transaction(async (unit) => {
      const topic = await unit.createTopic({
        ...defined(input),
        slug: input.slug,
        title: input.title,
        description: input.description,
        cefrLevel: input.cefrLevel,
        status: 'DRAFT',
      });
      await unit.audit(actor, 'content.topic.create', 'Topic', topic.id);
      return topic;
    });
  }
  patchTopic(actor: string, id: string, input: AdminTopicPatchDto) {
    return this.repository.transaction(async (unit) => {
      const topic = needed(await unit.topic(id));
      this.draft(topic);
      if (input.cefrLevel) await this.topicLevel(unit, topic, input.cefrLevel);
      await this.mediaLink(unit, input.coverMediaId, 'IMAGE');
      const { coverMediaId, ...fields } = defined(input);
      const updated = await unit.updateTopic(id, {
        ...fields,
        ...(coverMediaId === undefined
          ? {}
          : {
              coverMedia: coverMediaId
                ? { connect: { id: coverMediaId } }
                : { disconnect: true },
            }),
      });
      await unit.audit(actor, 'content.topic.update', 'Topic', id);
      return updated;
    });
  }
  publish(actor: string, id: string) {
    return this.repository.transaction(async (unit) => {
      const topic = needed(await unit.topic(id));
      this.draft(topic);
      const errors = this.publication.topicIssues(topic);
      if (errors.length) throw new RequestValidationException(errors);
      for (const link of topic.vocabulary) {
        await unit.updateSense(link.vocabularySenseId, { status: 'PUBLISHED' });
        await unit.updateEntry(link.vocabularySense.entryId, {
          status: 'PUBLISHED',
        });
      }
      const result = await unit.updateTopic(id, {
        status: 'PUBLISHED',
        publishedAt: new Date(),
      });
      await unit.audit(actor, 'content.topic.publish', 'Topic', id, {
        senseCount: topic.vocabulary.length,
      });
      return result;
    });
  }
  unpublish(actor: string, id: string) {
    return this.repository.transaction(async (unit) => {
      const topic = needed(await unit.topic(id));
      if (topic.status !== 'PUBLISHED')
        conflict(
          'status',
          'publishedRequired',
          'Only a published topic can be unpublished.',
        );
      const result = await unit.updateTopic(id, {
        status: 'DRAFT',
        publishedAt: null,
      });
      await unit.audit(actor, 'content.topic.unpublish', 'Topic', id);
      return result;
    });
  }
  archiveTopic(actor: string, id: string) {
    return this.repository.transaction(async (unit) => {
      const topic = needed(await unit.topic(id));
      this.draft(topic);
      const result = await unit.updateTopic(id, {
        status: 'ARCHIVED',
        publishedAt: null,
      });
      await unit.audit(actor, 'content.topic.archive', 'Topic', id);
      return result;
    });
  }
  attach(actor: string, topicId: string, input: TopicVocabularyCreateDto) {
    return this.repository.transaction(async (unit) => {
      const topic = needed(await unit.topic(topicId));
      this.draft(topic);
      const sense = needed(await unit.sense(input.vocabularySenseId));
      if (sense.status === 'ARCHIVED' || sense.entry.status === 'ARCHIVED')
        invalid(
          'vocabularySenseId',
          'archivedContent',
          'Select an active vocabulary sense and entry.',
        );
      if (topic.cefrLevel !== sense.cefrLevel)
        invalid(
          'vocabularySenseId',
          'levelMismatch',
          'Sense level must match topic level.',
        );
      if (topic.vocabulary.length >= 100)
        invalid(
          'vocabulary',
          'maximumSenses',
          'A topic supports at most 100 senses.',
        );
      if (topic.vocabulary.some((link) => link.vocabularySenseId === sense.id))
        conflict(
          'vocabularySenseId',
          'duplicate',
          'This sense is already attached to the topic.',
        );
      const result = await unit.addAssociation({
        topic: { connect: { id: topicId } },
        vocabularySense: { connect: { id: sense.id } },
        displayOrder: input.displayOrder,
        note: input.note,
      });
      await unit.audit(actor, 'content.association.add', 'Topic', topicId, {
        senseId: sense.id,
      });
      return result;
    });
  }
  senseOptions(topicId: string, query: TopicSenseOptionsQueryDto) {
    return this.repository.transaction(async (unit) => {
      const topic = needed(await unit.topic(topicId));
      this.draft(topic);
      if (topic.vocabulary.length >= 100)
        return page(query, { records: [], total: 0 });
      const search = literal(query.search?.normalize('NFC'));
      const result = await unit.senseOptions(
        {
          cefrLevel: topic.cefrLevel,
          status: query.status ?? { in: ['DRAFT', 'PUBLISHED'] },
          entry: { status: { in: ['DRAFT', 'PUBLISHED'] } },
          topics: { none: { topicId } },
          ...(search
            ? {
                OR: [
                  { entry: { headword: { contains: search } } },
                  { meaningVi: { contains: search } },
                ],
              }
            : {}),
        },
        (query.page - 1) * query.limit,
        query.limit,
      );
      return page(query, result);
    });
  }
  patchAssociation(
    actor: string,
    topicId: string,
    senseId: string,
    input: TopicVocabularyPatchDto,
  ) {
    return this.repository.transaction(async (unit) => {
      const topic = needed(await unit.topic(topicId));
      this.draft(topic);
      if (!topic.vocabulary.some((link) => link.vocabularySenseId === senseId))
        throw new NotFoundException();
      const result = await unit.updateAssociation(
        topicId,
        senseId,
        defined(input),
      );
      await unit.audit(actor, 'content.association.update', 'Topic', topicId, {
        senseId,
      });
      return result;
    });
  }
  detach(actor: string, topicId: string, senseId: string) {
    return this.repository.transaction(async (unit) => {
      const topic = needed(await unit.topic(topicId));
      this.draft(topic);
      if (!topic.vocabulary.some((link) => link.vocabularySenseId === senseId))
        throw new NotFoundException();
      await unit.removeAssociation(topicId, senseId);
      await unit.audit(actor, 'content.association.remove', 'Topic', topicId, {
        senseId,
      });
    });
  }
  listEntries(query: AdminEntryQueryDto) {
    const search = literal(query.search);
    return this.repository
      .listEntries(
        {
          status: query.status,
          ...(search ? { headword: { contains: search } } : {}),
        },
        (query.page - 1) * query.limit,
        query.limit,
      )
      .then((result) => page(query, result));
  }
  async entry(id: string) {
    return needed(await this.repository.entry(id));
  }
  createEntry(actor: string, input: AdminEntryCreateDto) {
    return this.repository.transaction(async (unit) => {
      const headword = input.headword.normalize('NFC');
      const result = await unit.createEntry({
        headword,
        normalizedHeadword: canonicalHeadword(headword),
        ipa: input.ipa,
        status: 'DRAFT',
      });
      await unit.audit(
        actor,
        'content.entry.create',
        'VocabularyEntry',
        result.id,
      );
      return result;
    });
  }
  private entryReferences(id: string): Prisma.TopicWhereInput {
    return { vocabulary: { some: { vocabularySense: { entryId: id } } } };
  }
  patchEntry(actor: string, id: string, input: AdminEntryPatchDto) {
    return this.repository.transaction(async (unit) => {
      const current = needed(await unit.entry(id));
      await this.noPublished(unit, this.entryReferences(id));
      await this.mediaLink(unit, input.pronunciationAudioId, 'AUDIO', id);
      const effectiveAudioId =
        input.pronunciationAudioId === undefined
          ? current.pronunciationAudioId
          : input.pronunciationAudioId;
      if (effectiveAudioId) {
        const audio = needed(await unit.media(effectiveAudioId));
        if (!enrichmentTextValid(audio, input.headword ?? current.headword))
          invalid(
            'pronunciationAudioId',
            'pronunciationTextMismatch',
            'Unlink outdated generated audio before changing the headword.',
          );
      }
      const { pronunciationAudioId, headword, ...fields } = defined(input);
      const result = await unit.updateEntry(id, {
        ...fields,
        ...(headword
          ? {
              headword: headword.normalize('NFC'),
              normalizedHeadword: canonicalHeadword(headword),
            }
          : {}),
        ...(pronunciationAudioId === undefined
          ? {}
          : {
              pronunciationAudio: pronunciationAudioId
                ? { connect: { id: pronunciationAudioId } }
                : { disconnect: true },
            }),
        status: 'DRAFT',
      });
      await unit.audit(actor, 'content.entry.update', 'VocabularyEntry', id);
      return result;
    });
  }
  archiveEntry(actor: string, id: string) {
    return this.repository.transaction(async (unit) => {
      needed(await unit.entry(id));
      await this.noPublished(unit, this.entryReferences(id));
      const result = await unit.updateEntry(id, { status: 'ARCHIVED' });
      await unit.audit(actor, 'content.entry.archive', 'VocabularyEntry', id);
      return result;
    });
  }
  createSense(actor: string, entryId: string, input: AdminSenseCreateDto) {
    return this.repository.transaction(async (unit) => {
      const entry = needed(await unit.entry(entryId));
      if (entry.status === 'ARCHIVED')
        invalid(
          'entryId',
          'archivedContent',
          'Restore the entry before adding senses.',
        );
      const result = await unit.createSense({
        ...input,
        entry: { connect: { id: entryId } },
        status: 'DRAFT',
      });
      await unit.audit(
        actor,
        'content.sense.create',
        'VocabularySense',
        result.id,
      );
      return result;
    });
  }
  private senseReferences(id: string): Prisma.TopicWhereInput {
    return { vocabulary: { some: { vocabularySenseId: id } } };
  }
  patchSense(actor: string, id: string, input: AdminSensePatchDto) {
    return this.repository.transaction(async (unit) => {
      const sense = needed(await unit.sense(id));
      await this.noPublished(unit, this.senseReferences(id));
      if (
        input.cefrLevel &&
        sense.topics.some((link) => link.topic.cefrLevel !== input.cefrLevel)
      )
        invalid(
          'cefrLevel',
          'levelMismatch',
          'Detach the sense from topics at other levels before changing its level.',
        );
      await this.mediaLink(unit, input.imageMediaId, 'IMAGE', id);
      const { imageMediaId, ...fields } = defined(input);
      const result = await unit.updateSense(id, {
        ...fields,
        ...(imageMediaId === undefined
          ? {}
          : {
              imageMedia: imageMediaId
                ? { connect: { id: imageMediaId } }
                : { disconnect: true },
            }),
        status: 'DRAFT',
      });
      await unit.audit(actor, 'content.sense.update', 'VocabularySense', id);
      return result;
    });
  }
  archiveSense(actor: string, id: string) {
    return this.repository.transaction(async (unit) => {
      needed(await unit.sense(id));
      await this.noPublished(unit, this.senseReferences(id));
      const result = await unit.updateSense(id, { status: 'ARCHIVED' });
      await unit.audit(actor, 'content.sense.archive', 'VocabularySense', id);
      return result;
    });
  }
  listMedia(query: AdminMediaQueryDto) {
    const search = literal(query.search?.normalize('NFC'));
    return this.repository
      .listMedia(
        {
          type: query.type,
          status: query.status,
          ...(search
            ? {
                OR: [
                  { id: { startsWith: search } },
                  { altText: { contains: search } },
                  { locale: { contains: search } },
                  { accent: { contains: search } },
                  { source: { contains: search } },
                  { license: { contains: search } },
                  { attribution: { contains: search } },
                ],
              }
            : {}),
        },
        (query.page - 1) * query.limit,
        query.limit,
      )
      .then((result) => page(query, result));
  }
  private mediaReferences(id: string): Prisma.TopicWhereInput {
    return {
      OR: [
        { coverMediaId: id },
        {
          vocabulary: {
            some: {
              vocabularySense: {
                OR: [
                  { imageMediaId: id },
                  { entry: { pronunciationAudioId: id } },
                ],
              },
            },
          },
        },
      ],
    };
  }
  private validUrl(input: { publicUrl?: string }) {
    if (input.publicUrl !== undefined && !usablePublicUrl(input.publicUrl))
      invalid(
        'publicUrl',
        'unsafeUrl',
        'Use HTTPS without credentials, query or fragment.',
      );
  }
  createMedia(actor: string, input: AdminMediaCreateDto) {
    if (input.storageKey?.startsWith('vocastep-media/'))
      invalid(
        'storageKey',
        'managedAsset',
        'Use the media upload flow for managed storage assets.',
      );
    this.validUrl(input);
    return this.repository.transaction(async (unit) => {
      const result = await unit.createMedia({ ...input, status: 'DRAFT' });
      await unit.audit(actor, 'content.media.create', 'MediaAsset', result.id);
      return result;
    });
  }
  patchMedia(actor: string, id: string, input: AdminMediaPatchDto) {
    if (input.storageKey?.startsWith('vocastep-media/'))
      invalid(
        'storageKey',
        'managedAsset',
        'Use the media upload flow for managed storage assets.',
      );
    this.validUrl(input);
    return this.repository.transaction(async (unit) => {
      const media = needed(await unit.media(id));
      if (
        media.storageProvider &&
        (input.storageKey !== undefined ||
          input.mimeType !== undefined ||
          input.publicUrl !== undefined)
      )
        invalid(
          'media',
          'managedAsset',
          'Managed asset pointers are immutable; upload a replacement asset instead.',
        );
      await this.noPublished(unit, this.mediaReferences(id));
      if (media.status === 'APPROVED')
        conflict(
          'status',
          'reviewRequired',
          'Reject the asset with a reason before changing approved metadata.',
        );
      const result = await unit.updateMedia(id, {
        ...defined(input),
        ...(media.storageProvider ? { publicUrl: null } : {}),
        status: 'DRAFT',
        reviewedAt: null,
        reviewedBy: { disconnect: true },
        rejectionReason: null,
      });
      await unit.audit(actor, 'content.media.update', 'MediaAsset', id);
      return result;
    });
  }
  async approve(actor: string, id: string) {
    await this.media.assertReviewable(id);
    return this.repository.transaction(async (unit) => {
      const media = needed(await unit.media(id));
      if (media.status !== 'DRAFT')
        conflict(
          'status',
          'draftRequired',
          'Edit rejected metadata back to draft before approval.',
        );
      let publicUrl = media.publicUrl;
      if (media.storageProvider) {
        const s = this.config?.get('MEDIA', { infer: true });
        if (!s) mediaError('STORAGE_NOT_CONFIGURED', 503);
        if (media.storageScope !== storageScope(s))
          mediaError('UPLOAD_CONFLICT', 409);
        publicUrl = mediaGatewayUrl(
          s.publicBaseUrl,
          media.id,
          this.config?.get('NODE_ENV', { infer: true }),
        );
      }
      const errors = this.publication.mediaIssues({ ...media, publicUrl });
      if (errors.length) throw new RequestValidationException(errors);
      const result = await unit.updateMedia(id, {
        publicUrl,
        status: 'APPROVED',
        reviewedBy: { connect: { id: actor } },
        reviewedAt: new Date(),
        rejectionReason: null,
      });
      await unit.audit(actor, 'content.media.approve', 'MediaAsset', id);
      return result;
    });
  }
  reject(actor: string, id: string, reason: string) {
    return this.repository.transaction(async (unit) => {
      const media = needed(await unit.media(id));
      await this.noPublished(unit, this.mediaReferences(id));
      const result = await unit.updateMedia(id, {
        ...(media.storageProvider ? { publicUrl: null } : {}),
        status: 'ARCHIVED',
        reviewedBy: { connect: { id: actor } },
        reviewedAt: new Date(),
        rejectionReason: reason,
      });
      await unit.audit(actor, 'content.media.reject', 'MediaAsset', id);
      return result;
    });
  }
}
